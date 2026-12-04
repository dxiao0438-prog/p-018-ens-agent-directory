// 阶段 C：ERC-8004 注册 3 个 agent → 补写 agent-registration 记录（ENSIP-25 + 前端展示键）
// 用法：node stage-c-erc8004.mjs
import {
  ADDR, PARENT, AGENTS, ERC7930, clients, balance, sendTx, log, txLink,
  saveState, loadState, erc8004Abi, agentUriJson,
  encodeFunctionData,
} from './lib.mjs';
import { packetToBytes } from 'viem/ens';
import { toHex } from 'viem';

const st = loadState();
if (!st.permissionedResolver) throw new Error('state 里没有 permissionedResolver，先跑阶段 B2');
const resolver = st.permissionedResolver;
const { publicClient, wallet, account } = await clients();
log('wallet:', account.address, 'resolver:', resolver);
await balance(publicClient, account.address);

const permAbi = (await import('viem')).parseAbi([
  'function setText(bytes name, string key, string value)',
  'function multicall(bytes[] data) returns (bytes[])',
]);
const dns = (name) => toHex(packetToBytes(name));
const enc = (fn, args) => encodeFunctionData({ abi: permAbi, functionName: fn, args });

const agentIds = {};
for (const agent of AGENTS) {
  const name = `${agent.label}.${PARENT}`;
  const uriJson = agentUriJson(agent);
  const agentURI = 'data:application/json;base64,' + Buffer.from(uriJson, 'utf8').toString('base64');
  log(`agentURI[${agent.label}] len=${agentURI.length}`);

  // 先模拟，拿到预测 agentId
  const predicted = await publicClient.simulateContract({
    address: ADDR.ERC8004Identity, abi: erc8004Abi, functionName: 'register',
    args: [agentURI], account: wallet.account,
  }).then((r) => r.result).catch((e) => { throw new Error(`SIMULATE FAIL register ${name}: ${String(e?.message || e).slice(0, 300)}`); });
  log(`predicted agentId[${agent.label}]:`, predicted.toString());

  const { hash, receipt } = await sendTx(publicClient, wallet, {
    address: ADDR.ERC8004Identity, abi: erc8004Abi, functionName: 'register',
    args: [agentURI], label: `ERC-8004 register ${name}`,
  });
  // 从 Registered 事件核对 agentId（解析失败则用模拟值）
  let agentId = predicted;
  try {
    const logs = (await import('viem')).parseEventLogs({
      abi: erc8004Abi, eventName: 'Registered', logs: receipt.logs,
    });
    if (logs.length) agentId = logs[0].args.agentId;
  } catch (e) { log('event parse fallback to simulated id:', String(e?.message || e).slice(0, 120)); }
  log(`agentId[${agent.label}] =`, agentId.toString());
  // 验证 ownerOf
  try {
    const owner = await publicClient.readContract({
      address: ADDR.ERC8004Identity, abi: erc8004Abi, functionName: 'ownerOf', args: [agentId],
    });
    log(`ownerOf(${agentId}) =`, owner, owner.toLowerCase() === account.address.toLowerCase() ? 'OK' : 'MISMATCH');
  } catch (e) { log(`ownerOf check skipped:`, String(e?.message || e).slice(0, 120)); }
  agentIds[agent.label] = agentId.toString();
  saveState({ [`erc8004Tx_${agent.label}`]: hash, [`agentId_${agent.label}`]: agentId.toString() });

  // 补写两条记录：ENSIP-25 规范键 + 前端展示键
  const specKey = `agent-registration[${ERC7930.erc8004Identity}][${agentId}]`;
  const displayVal = JSON.stringify({
    registry: 'erc8004',
    registryAddress: ADDR.ERC8004Identity,
    agentId: agentId.toString(),
    explorer: `https://sepolia.etherscan.io/address/${ADDR.ERC8004Identity}`,
  });
  const { hash: rh } = await sendTx(publicClient, wallet, {
    address: resolver, abi: permAbi, functionName: 'multicall',
    args: [[
      enc('setText', [dns(name), specKey, '1']),
      enc('setText', [dns(name), 'agent-registration', displayVal]),
    ]],
    label: `agent-registration records ${name}`,
  });
  saveState({ [`agentRegTx_${agent.label}`]: rh });

  // 验证
  const v1 = await publicClient.getEnsText({ name, key: specKey });
  const v2 = await publicClient.getEnsText({ name, key: 'agent-registration' });
  log(`VERIFY ${name}: agent-registration[spec]=${v1} display=${v2 ? v2.slice(0, 120) : v2}`);
}
saveState({ agentIds });
await balance(publicClient, account.address);
log('STAGE C DONE. agentIds:', JSON.stringify(agentIds));
