// 阶段 F：把 4 个子名的 endpoint 记录更新为稳定的 Cloudflare Worker URL，
// 并刷新各名 agent-context JSON 里内嵌的 endpoints.mcp（阶段 E 只改了两键，
// context 里仍嵌着已死的 asbue 旧隧道 URL）。
// 用法：node stage-f-update-endpoint-worker.mjs
// 背景：Worker 已部署并验证通过（https://p-018-ens-agent-directory.dxiao0438.workers.dev），
// pinggy 隧道约 2026-12-05 06:01 CST 过期。只走 Sepolia 测试网；
// 每名 1 笔 multicall（3 个 setText：agent-endpoint / agent-endpoint[mcp] / agent-context），共 4 笔。
// 用父名持有者 setRecords（per-account PermissionedResolver 路径；PublicResolverV2 已实测走不通）。
import {
  PARENT, clients, balance, sendTx, log, txLink, saveState, loadState,
  toHex, encodeFunctionData,
} from './lib.mjs';
import { packetToBytes } from 'viem/ens';
import { parseAbi } from 'viem';

const NEW_ENDPOINT = 'https://p-018-ens-agent-directory.dxiao0438.workers.dev';
const NAMES = ['researcher', 'trader', 'curator', 'scout1'];
const KNOWN_RESOLVER = '0x9367Ee6BB97a738cB95b7cB2b00a5FEB61e5CB7B';

const permAbi = parseAbi([
  'function setText(bytes name, string key, string value)',
  'function multicall(bytes[] data) returns (bytes[])',
]);

const st = loadState();
const resolver = st.permissionedResolver || KNOWN_RESOLVER;
if (resolver.toLowerCase() !== KNOWN_RESOLVER.toLowerCase()) {
  throw new Error(`resolver 与 STATUS.md 不一致: ${resolver}`);
}
const { publicClient, wallet, account } = await clients();
log('wallet:', account.address);
log('resolver:', resolver);
await balance(publicClient, account.address);

const dns = (name) => toHex(packetToBytes(name));
const enc = (fn, args) => encodeFunctionData({ abi: permAbi, functionName: fn, args });

for (const label of NAMES) {
  const name = `${label}.${PARENT}`;
  // 预读当前两键与 context：确认是否已是目标值（已是则跳过，避免重复发交易）
  const curEp = await publicClient.getEnsText({ name, key: 'agent-endpoint' }).catch(() => null);
  const curMcp = await publicClient.getEnsText({ name, key: 'agent-endpoint[mcp]' }).catch(() => null);
  const curCtxRaw = await publicClient.getEnsText({ name, key: 'agent-context' }).catch(() => null);
  log(`PRE ${name}: endpoint=${curEp} mcp=${curMcp}`);
  if (!curCtxRaw) throw new Error(`${name}: agent-context 读不到，停下`);
  const ctx = JSON.parse(curCtxRaw);
  const curCtxMcp = ctx?.endpoints?.mcp ?? null;
  log(`PRE ${name}: context.endpoints.mcp=${curCtxMcp}`);
  if (curEp === NEW_ENDPOINT && curMcp === NEW_ENDPOINT && curCtxMcp === NEW_ENDPOINT) {
    log(`SKIP ${name}: 三处已是 Worker URL`);
    continue;
  }
  // 只换 endpoints.mcp 一个值，其他字段原样保留
  ctx.endpoints = { ...(ctx.endpoints || {}), mcp: NEW_ENDPOINT };
  const newCtx = JSON.stringify(ctx);
  const d = dns(name);
  const { hash } = await sendTx(publicClient, wallet, {
    address: resolver, abi: permAbi, functionName: 'multicall',
    args: [[
      enc('setText', [d, 'agent-endpoint', NEW_ENDPOINT]),
      enc('setText', [d, 'agent-endpoint[mcp]', NEW_ENDPOINT]),
      enc('setText', [d, 'agent-context', newCtx]),
    ]],
    label: `endpoint+context update ${name}`,
  });
  saveState({ [`endpointWorkerUpdateTx_${label}`]: hash });
  log(`SAVED endpointWorkerUpdateTx_${label}:`, txLink(hash));
}
await balance(publicClient, account.address);
log('STAGE F DONE');
