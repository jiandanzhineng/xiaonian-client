const BASE_ENVIRONMENT_KEYS = Object.freeze([
  'PATH', 'HOME', 'USER', 'LOGNAME', 'SHELL',
  'USERPROFILE', 'HOMEDRIVE', 'HOMEPATH',
  'TMPDIR', 'TMP', 'TEMP', 'SYSTEMROOT', 'WINDIR', 'COMSPEC', 'PATHEXT',
  'LANG', 'TZ', 'CI', 'TERM', 'NO_COLOR', 'FORCE_COLOR',
]);

const DELIVERY_CHECK_INHERITED_KEYS = Object.freeze({
  'fresh-plugin-install': Object.freeze([
    'ST_IOT_OFFLINE_ASSETS',
    'ST_IOT_REQUIRE_OFFLINE',
    'ST_IOT_DISABLE_MIRRORS',
  ]),
  'ble-runtime': Object.freeze([
    'ST_IOT_REQUIRE_OFFLINE',
    'ST_IOT_DISABLE_MIRRORS',
    'ST_IOT_PYTHON_RUNTIME_ARCHIVE',
    'ST_IOT_PYTHON_WHEELHOUSE',
    'CUNZHI_BLE_PYTHON_BIN',
  ]),
});

function createDeliveryCheckEnvironment(source = process.env, inheritedKeys = []) {
  const canonicalKeys = new Map(
    [...BASE_ENVIRONMENT_KEYS, ...inheritedKeys].map((key) => [key.toUpperCase(), key]),
  );
  const env = {};
  for (const [key, value] of Object.entries(source)) {
    const upperKey = key.toUpperCase();
    const canonicalKey = canonicalKeys.get(upperKey) || (upperKey.startsWith('LC_') ? upperKey : '');
    if (canonicalKey) env[canonicalKey] = value;
  }
  return env;
}

function deliveryCheckEnvironmentFor(checkId, source = process.env) {
  return createDeliveryCheckEnvironment(source, DELIVERY_CHECK_INHERITED_KEYS[checkId] || []);
}

module.exports = {
  BASE_ENVIRONMENT_KEYS,
  DELIVERY_CHECK_INHERITED_KEYS,
  createDeliveryCheckEnvironment,
  deliveryCheckEnvironmentFor,
};
