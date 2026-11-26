// Chunked event reading. Aevum's RPC rejects eth_getLogs ranges over 1,000
// blocks, so history is fetched in slices and merged.

export const LOG_CHUNK = 1000n;

export async function getLogsChunked(client, { address, event, args, fromBlock, toBlock }) {
  const latest = toBlock ?? (await client.getBlockNumber());
  const start = fromBlock ?? 0n;
  const logs = [];
  for (let from = start; from <= latest; from += LOG_CHUNK) {
    const to = from + LOG_CHUNK - 1n > latest ? latest : from + LOG_CHUNK - 1n;
    const slice = await client.getLogs({ address, event, args, fromBlock: from, toBlock: to });
    logs.push(...slice);
  }
  return logs;
}
