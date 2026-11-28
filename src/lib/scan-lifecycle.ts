/** Unwind temporary image resources even if a terminated worker never settles its job. */
export async function abortableRecognition<T>(job: Promise<T>, signal: AbortSignal): Promise<T> {
  let abort = () => {};
  const stopped = new Promise<never>((_, reject) => {
    abort = () => reject(signal.reason ?? new Error("Recognition cancelled"));
    if (signal.aborted) abort();
    else signal.addEventListener("abort", abort, { once: true });
  });
  try {
    return await Promise.race([job, stopped]);
  } finally {
    signal.removeEventListener("abort", abort);
  }
}
