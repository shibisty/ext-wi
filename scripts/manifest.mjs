// Single source for the Chrome and Firefox manifests.

/** @param {'chrome' | 'firefox'} target @param {string} version */
export function createManifest(target, version) {
  const icons = { 16: 'icons/16.png', 48: 'icons/48.png', 128: 'icons/128.png' };
  const manifest = {
    manifest_version: 3,
    name: '__MSG_extName__',
    short_name: 'WHOIS',
    version,
    description: '__MSG_extDescription__',
    default_locale: 'en',
    permissions: ['activeTab', 'storage', 'alarms'],
    host_permissions: [
      'https://rdap.org/*',
      'https://*/rdap/*',
      'https://dns.google/*',
      'https://ipwho.is/*',
      'https://tranco-list.eu/*',
      'https://api.ipify.org/*',
      'https://api6.ipify.org/*',
    ],
    action: {
      default_title: '__MSG_actionTitle__',
      default_popup: 'popup.html',
      default_icon: icons,
    },
    icons,
  };

  if (target === 'chrome') {
    manifest.background = { service_worker: 'background.js' };
  } else {
    manifest.background = { scripts: ['background.js'] };
    manifest.browser_specific_settings = {
      gecko: {
        id: 'whois-lookup@example.local',
        strict_min_version: '115.0',
        // Required by AMO for new submissions. Looked-up domains/IPs are sent to the public
        // RDAP/DNS/geo services listed in host_permissions — adjust if your policy reads differently.
        data_collection_permissions: { required: ['browsingActivity'] },
      },
    };
  }
  return manifest;
}
