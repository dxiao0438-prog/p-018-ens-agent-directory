// 复核 grantSetterRoles：用真实 DNS 名模拟调用（上一版误用 '0x' 空名导致全 revert）
// 只模拟，不发交易。
import { ADDR, PARENT, clients, log, loadState } from './lib.mjs';
import { packetToBytes } from 'viem/ens';
import { toHex } from 'viem';

const st = loadState();
const resolver = st.permissionedResolver;
const delegate = st.delegateAddress;
const { publicClient, wallet, account } = await clients();
const permAbi = (await import('viem')).parseAbi([
  'function setText(bytes name, string key, string value)',
]);
const dns = (name) => toHex(packetToBytes(name));
const name = `researcher.${PARENT}`;

async function simAs(from, key, label) {
  try {
    await publicClient.simulateContract({
      address: resolver, abi: permAbi, functionName: 'setText',
      args: [dns(name), key, 'probe-value'], account: from,
    });
    log(`${label}: OK (simulation passed)`);
    return 'OK';
  } catch (e) {
    log(`${label}: REVERT:`, String(e?.message || e).slice(0, 300));
    return 'REVERT';
  }
}

log('resolver:', resolver, 'delegate:', delegate, 'name:', name);
await simAs(delegate, 'agent-context', 'delegate setText agent-context (expect OK)');
await simAs(delegate, 'description', 'delegate setText description (expect REVERT)');
await simAs(account.address, 'description', 'owner setText description (expect OK)');
await simAs(account.address, 'agent-context', 'owner setText agent-context (expect OK)');
