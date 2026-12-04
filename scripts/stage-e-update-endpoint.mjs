// 阶段 E：把 4 个子名的 agent-endpoint / agent-endpoint[mcp] 更新为新隧道 URL
// 用法：node stage-e-update-endpoint.mjs
// 背景：虚机重启后旧 pinggy 隧道死亡，父级重起服务得新 URL；链上记录仍指向旧 URL。
// 只走 Sepolia 测试网；每名 1 笔 multicall（2 个 setText），共 4 笔。
// 用父名持有者 setRecords（per-account PermissionedResolver 路径；PublicResolverV2 已实测走不通）。
import {
  PARENT, clients, balance, sendTx, log, txLink, saveState, loadState,
  toHex, encodeFunctionData,
} from './lib.mjs';
import { packetToBytes } from 'viem/ens';
import { parseAbi } from 'viem';

const NEW_ENDPOINT = 'https://yellr-2a04-4e41-34-21a0--a8a7-a1a0.free.pinggy.net';
const OLD_ENDPOINT = 'https://asbue-87-81-233-73.free.pinggy.net';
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
  // 预读：确认当前值确实是旧 URL（已是新 URL 则跳过，避免重复发交易）
  const cur = await publicClient.getEnsText({ name, key: 'agent-endpoint' }).catch(() => null);
  log(`PRE ${name}: agent-endpoint=${cur}`);
  if (cur === NEW_ENDPOINT) { log(`SKIP ${name}: 已是新 URL`); continue; }
  const d = dns(name);
  const { hash } = await sendTx(publicClient, wallet, {
    address: resolver, abi: permAbi, functionName: 'multicall',
    args: [[
      enc('setText', [d, 'agent-endpoint', NEW_ENDPOINT]),
      enc('setText', [d, 'agent-endpoint[mcp]', NEW_ENDPOINT]),
    ]],
    label: `endpoint update ${name}`,
  });
  saveState({ [`endpointUpdateTx_${label}`]: hash });
  log(`SAVED endpointUpdateTx_${label}:`, txLink(hash));
}
await balance(publicClient, account.address);
log('STAGE E DONE');
