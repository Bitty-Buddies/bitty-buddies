// Bitty Hub is for personal computers. This spots a work or school computer: one joined to an organisation's
// network (Windows domain) or to its Microsoft Entra ID (Azure AD). A personal PC where someone has only added
// a work account (to Outlook or Teams, say) is NOT counted, so home users aren't blocked by mistake.
const { execFile } = require('child_process');
const path = require('path');

function check() {
  return new Promise(resolve => {
    if (process.platform !== 'win32') return resolve({ company: false });
    const exe = path.join(process.env.SystemRoot || 'C:\\Windows', 'System32', 'dsregcmd.exe');
    execFile(exe, ['/status'], { timeout: 8000, windowsHide: true }, (err, out = '') => {
      const yes = name => new RegExp(`^\\s*${name}\\s*:\\s*YES\\s*$`, 'im').test(out);
      if (!err && out) {
        if (yes('DomainJoined')) return resolve({ company: true, why: 'joined to an organisation’s network' });
        if (yes('AzureAdJoined') || yes('EnterpriseJoined')) return resolve({ company: true, why: 'joined to an organisation’s Microsoft Entra ID' });
        return resolve({ company: false });
      }
      // dsregcmd isn't there or didn't answer: fall back to the domain Windows signed in to.
      resolve(process.env.USERDNSDOMAIN ? { company: true, why: 'signed in to an organisation’s network' } : { company: false });
    });
  });
}
module.exports = { check };
