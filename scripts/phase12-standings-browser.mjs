import assert from "node:assert/strict";
import { chromium } from "playwright";

const base = process.env.GAMEFINDER_TEST_URL ?? "http://127.0.0.1:8112";
const browser = await chromium.launch({ channel: "chrome", headless: true });
let original;
const page = await browser.newPage({
  viewport: { width: 390, height: 844 },
  isMobile: true, hasTouch: true, serviceWorkers: "block",
});
page.setDefaultTimeout(15000);
await page.route("**/*", (r) => new URL(r.request().url()).origin === base ? r.continue() : r.abort());
const go = async (path) => {
  await page.goto(base + path, { waitUntil: "domcontentloaded" });
  await page.locator("[data-app-footer]").waitFor({ state: "attached" });
};
const plan = async (name) => {
  await go("/profile");
  await page.getByRole("heading", { name: "Subscription testing" }).waitFor();
  const button = page.getByRole("button", { name, exact: true });
  if ((await button.getAttribute("aria-pressed")) !== "true") {
    await button.click();
    await button.and(page.locator('[aria-pressed="true"]')).waitFor();
  }
};
const count = async (n) => {
  await page.getByText(n + " recorded " + (n === 1 ? "game" : "games"), { exact: true }).waitFor();
};
const rows = () => page.locator("ol > li");
const names = ["Lane", "Tim", "Alex", "Sam", "Guest"];
const players = names.map((name,i) => ({ id: "p"+i, name, color: "#254D32", createdAt: 1 }));
const four = players.slice(0,4).map(p=>p.id);
const session = (id, game, ids, winner, groupId) => ({
  id, bggId: game, playerIds: ids, groupId, at: Date.now(), shared: {},
  scores: ids.map(playerId => ({
    playerId, won: playerId === winner,
    values: game === "13" ? { settlements: playerId === winner ? 4 : 2, cities: 0, road: 0, army: 0, vpcards: playerId === winner ? 6 : 0 } : {},
  })),
});
const history = [
  ...Array.from({length: 12}, (_,i)=>session("c"+i,"13",i%2?[...four].reverse():four, four[i<4?0:i<9?1:i<11?2:3],"friends")),
  session("other-lineup","13",["p0","p1","p2","p4"],"p0","friends"),
  session("other-circle","13",four,"p0","family"),
  session("other-game","3931",["p0","p1"],"p1","friends"),
];
try {
  await go("/profile");
  await page.getByRole("heading",{name:"Subscription testing"}).waitFor();
  original = await page.locator('button[aria-pressed="true"]').filter({hasText:/^(Actual|Free|Premium)$/}).innerText();
  await plan("Premium");
  await go("/scoreboard");
  await page.getByRole("heading",{name:"Lifetime standings"}).waitFor();
  await count(0);
  await page.evaluate(({players,history})=>{
    const key="gamefinder-v2";
    const data=JSON.parse(localStorage.getItem(key));
    if(data.state.vaultOwnerId !== "dev-user") throw new Error("Not the isolated dev account");
    Object.assign(data.state,{tablePlayers:players,scoreSessions:history,lastPlayerIds:[]});
    localStorage.setItem(key,JSON.stringify(data));
  },{players,history});
  await page.reload();
  await count(15);
  await page.getByLabel("Game",{exact:true}).selectOption("13");
  await count(14);
  await page.getByLabel("Circle",{exact:true}).selectOption("friends");
  await count(13);
  await page.getByLabel("Exact players",{exact:true}).selectOption(JSON.stringify(four));
  await count(12);
  const rank=await rows().allTextContents();
  assert.equal(rank.length,4);
  for(const [i,name,wins] of [[0,"Tim",5],[1,"Lane",4],[2,"Alex",2],[3,"Sam",1]]) {
    assert.ok(rank[i].includes(name),rank[i]);
    assert.match(rank[i],new RegExp(wins+"wins$"));
  }
  assert.equal(await page.evaluate(()=>document.documentElement.scrollWidth <= innerWidth),true);
  await page.getByRole("button",{name:"Clear filters"}).click();
  await count(15);
  console.log("PASS mobile lifetime, game, named circle, exact lineup, clear filters, no horizontal overflow");
  await go("/game/3931/score");
  await page.getByRole("heading",{name:/scorecard/}).waitFor();
  const save=page.getByRole("button",{name:"Save to the ledger"});
  assert.equal(await save.isEnabled(),false);
  const seating=page.locator("section").filter({has:page.getByRole("heading",{name:"Who's playing?"})});
  await seating.getByRole("button",{name:"Lane",exact:true}).click();
  await seating.getByRole("button",{name:"Tim",exact:true}).click();
  assert.equal(await save.isEnabled(),false);
  const result=page.locator("section").filter({has:page.getByRole("heading",{name:"Result",exact:true})});
  await result.getByRole("button",{name:"Tim",exact:true}).click();
  await save.click();
  await page.getByText("Score saved.",{exact:true}).waitFor();
  await go("/scoreboard");
  await count(16);
  await page.getByLabel("Game",{exact:true}).selectOption("3931");
  await count(2);
  assert.match((await rows().first().innerText()),/Tim/);
  await page.reload();
  await count(16);
  console.log("PASS actual score entry, validation, saved history and reload");
  await plan("Free");
  await go("/scoreboard");
  await page.getByRole("heading",{name:"Scores & Win History is Premium"}).waitFor();
  assert.equal(await rows().count(),0);
  await go("/game/3931/score");
  await page.getByRole("heading",{name:"Scores & Win History is Premium"}).waitFor();
  await plan("Premium");
  await go("/scoreboard");
  await count(16);
  console.log("PASS Free blocks scorecard and standings; restoring Premium retains all history");
} finally {
  try { if(original) await plan(original); }
  finally { await browser.close(); }
}
