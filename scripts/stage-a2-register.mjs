// 阶段 A2：用 /tmp/p018-state.json 里的同一 secret 完成 register（commit 已上链，勿重做）
// 用法：node stage-a2-register.mjs
import {
  ADDR, ZERO, ZERO32, LABEL, DURATION, clients, balance, sendTx, log, txLink,
  saveState, loadState, registrarAbi, registryAbi,
} from './lib.mjs';

const st = loadState();
if (!st.secret) throw new Error('state 里没有 secret，先跑 stage-a-register.mjs 做到 commit');
const { publicClient, wallet, account } = await clients();
log('wallet:', account.address);
await balance(publicClient, account.address);

const { hash, receipt } = await sendTx(publicClient, wallet, {
  address: ADDR.ETHRegistrar, abi: registrarAbi, functionName: 'register',
  args: [LABEL, account.address, st.secret, ZERO, ADDR.PublicResolverV2, DURATION, ADDR.MockUSDC, ZERO32],
  label: 'register dreamscape-agents.eth',
});
saveState({ parentTx: hash });

// 验证
const avail = await publicClient.readContract({
  address: ADDR.ETHRegistrar, abi: registrarAbi, functionName: 'isAvailable', args: [LABEL],
});
log('isAvailable after register (expect false):', avail);
const resolver = await publicClient.readContract({
  address: ADDR.ETHRegistry, abi: registryAbi, functionName: 'getResolver', args: [LABEL],
});
log('getResolver(dreamscape-agents) =', resolver, '(expect PublicResolverV2', ADDR.PublicResolverV2 + ')');
const subreg = await publicClient.readContract({
  address: ADDR.ETHRegistry, abi: registryAbi, functionName: 'getSubregistry', args: [LABEL],
});
log('getSubregistry(dreamscape-agents) =', subreg, '(0x0 = 需部署 UserRegistry proxy)');
const expiry = await publicClient.readContract({
  address: ADDR.ETHRegistry, abi: registryAbi, functionName: 'findExpiry', args: [LABEL],
});
log('parent expiry:', expiry.toString(), new Date(Number(expiry) * 1000).toISOString());
const tokenId = await publicClient.readContract({
  address: ADDR.ETHRegistry, abi: registryAbi, functionName: 'findTokenId', args: [LABEL],
});
log('parent tokenId:', tokenId.toString());
saveState({ parentExpiry: expiry.toString(), parentResolver: resolver, parentSubregistry: subreg, parentTokenId: tokenId.toString() });
await balance(publicClient, account.address);
log('STAGE A DONE. parentTx:', txLink(hash));
