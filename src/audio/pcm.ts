/** Receives raw 16 kHz mono 16-bit PCM frames (decision 0010). Task 7 adds helpers. */
export type PcmSink = { write(frame: Int16Array): void };
