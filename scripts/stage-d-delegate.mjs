// 阶段 D：grantSetterRoles 委托实测（只授权 agent-context 一个键）+ spawn 脚本 + 最终全量验证
// 用法：node stage-d-delegate.mjs
import {
  ADDR, PARENT, AGENTS, clients, balance, sendTx, log, txLink,
  saveState, loadState, encodeFunctionData,
} from './lib.mjs';
import { generatePrivateKey, privateKeyToAccount } from 'viem/accounts';

const st = loadState();
if (!st.permissionedResolver) throw new Error('state 里没有 permissionedResolver，先跑阶段 B2');
const resolver = st.permissionedResolver;
const { publicClient, wallet, account } = await clients();
log('wallet:', account.address, 'resolver:', resolver);
await balance(publicClient, account.address);

const permAbi = (await import('viem')).parseAbi([
  'function setText(bytes name, string key, string value)',
  'function grantSetterRoles(bytes setter, address account)',
]);

// 1. 生成一个全新的委托地址（只用地址，不存私钥、不花钱）
const delegate = privateKeyToAccount(generatePrivateKey());
log('delegate address (fresh, unfunded):', delegate.address);

// 2. 授权：只允许该地址改 agent-context 一个键
const setter = encodeFunctionData({
  abi: permAbi, functionName: 'setText', args: ['0x', 'agent-context', ''],
});
const { hash } = await sendTx(publicClient, wallet, {
  address: resolver, abi: permAbi, functionName: 'grantSetterRoles',
  args: [setter, delegate.address], label: 'grantSetterRoles agent-context -> delegate',
});
saveState({ grantSetterRolesTx: hash, delegateAddress: delegate.address });

// 3. 行为验证（模拟调用，不花 gas）：委托地址能改 agent-context，但改 description 应 revert
async function simAs(from, key) {
  try {
    await publicClient.simulateContract({
      address: resolver, abi: permAbi, functionName: 'setText',
      args: ['0x', key, 'probe'], account: from,
    });
    return 'OK';
  } catch (e) { return 'REVERT: ' + String(e?.message || e).slice(0, 160); }
}
log('delegate setText agent-context (expect OK):', await simAs(delegate.address, 'agent-context'));
log('delegate setText description (expect REVERT):', await simAs(delegate.address, 'description'));
log('owner setText description (expect OK):', await simAs(account.address, 'description'));

// 4. 最终全量验证：4 个名字 × 前端读取的全部键
const keys = ['agent-context', 'agent-endpoint', 'agent-endpoint[mcp]', 'agent-registration', 'payment-asset', 'payment-chain', 'payment-preference'];
for (const name of [PARENT, ...AGENTS.map((a) => `${a.label}.${PARENT}`)]) {
  const out = { name, address: await publicClient.getEnsAddress({ name }) };
  for (const k of keys) {
    try { out[k] = await publicClient.getEnsText({ name, key: k }); } catch (e) { out[k] = 'ERR ' + String(e?.message || e).slice(0, 80); }
  }
  log('FINAL', JSON.stringify(out, null, 0).slice(0, 900));
}
await balance(publicClient, account.address);
log('STAGE D DONE. grantSetterRolesTx:', txLink(hash));
