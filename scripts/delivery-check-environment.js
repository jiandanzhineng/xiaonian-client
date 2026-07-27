const BASE_ENVIRONMENT_KEYS = Object.freeze([
  'PATH', 'HOME', 'USER', 'LOGNAME', 'SHELL',
  'USERPROFILE', 'HOMEDRIVE', 'HOMEPATH',
  'TMPDIR', 'TMP', 'TEMP', 'SYSTEMROOT', 'WINDIR', 'COMSPEC', 'PATHEXT',
  'LANG', 'TZ', 'CI', 'TERM', 'NO_COLOR', 'FORCE_COLOR',
]);

const DELIVERY_CHECK_INHERITED_KEYS = Object.freeze({
  'ble-runtime': Object.freeze([
    'ST_IOT_REQUIRE_OFFLINE',
    'ST_IOT_DISABLE_MIRRORS',
    'ST_IOT_PYTHON_RUNTIME_ARCHIVE',
    'ST_IOT_PYTHON_WHEELHOUSE',
    'CUNZHI_BLE_PYTHON_BIN',
  ]),
});

const RED_TEAM_CHECK_INHERITED_KEYS = Object.freeze({
  'ble-mutation-negative-controls': Object.freeze([
    'ST_IOT_DELIVERY_RUN_ID',
    'CUNZHI_BLE_PYTHON_BIN',
  ]),
});

const RED_TEAM_CHECK_OVERRIDE_KEYS = Object.freeze({
  'strict-offline-clean-room-install': Object.freeze([
    'ST_IOT_OFFLINE_ASSETS',
  ]),
});

const RED_TEAM_NPM_AUDIT_OVERRIDE_KEYS = Object.freeze([
  'npm_config_cache',
  'npm_config_userconfig',
  'npm_config_globalconfig',
  'npm_config_logs_dir',
]);

function createDeliveryCheckEnvironment(source = process.env, inheritedKeys = []) {
  const canonicalKeys = new Map(
    [...BASE_ENVIRONMENT_KEYS, ...inheritedKeys].map((key) => [key.toUpperCase(), key]),
  );
  const env = {};
  const aliases = new Map();
  for (const [key, value] of Object.entries(source)) {
    const upperKey = key.toUpperCase();
    const canonicalKey = canonicalKeys.get(upperKey) || (upperKey.startsWith('LC_') ? upperKey : '');
    if (!canonicalKey) continue;
    const previous = aliases.get(canonicalKey);
    if (previous && previous.value !== value) {
      throw new Error(`conflicting environment aliases for ${canonicalKey}: ${previous.key} and ${key}`);
    }
    if (!previous) aliases.set(canonicalKey, { key, value });
    env[canonicalKey] = value;
  }
  return env;
}

function deliveryCheckEnvironmentFor(checkId, source = process.env) {
  return createDeliveryCheckEnvironment(source, DELIVERY_CHECK_INHERITED_KEYS[checkId] || []);
}

function redTeamCheckEnvironmentFor(checkId, source = process.env, overrides = {}) {
  const overrideKeys = checkId.startsWith('dependency-audit:')
    ? RED_TEAM_NPM_AUDIT_OVERRIDE_KEYS
    : (RED_TEAM_CHECK_OVERRIDE_KEYS[checkId] || []);
  return {
    ...createDeliveryCheckEnvironment(source, RED_TEAM_CHECK_INHERITED_KEYS[checkId] || []),
    ...createDeliveryCheckEnvironment(overrides, overrideKeys),
  };
}

module.exports = {
  BASE_ENVIRONMENT_KEYS,
  DELIVERY_CHECK_INHERITED_KEYS,
  RED_TEAM_CHECK_INHERITED_KEYS,
  RED_TEAM_CHECK_OVERRIDE_KEYS,
  RED_TEAM_NPM_AUDIT_OVERRIDE_KEYS,
  createDeliveryCheckEnvironment,
  deliveryCheckEnvironmentFor,
  redTeamCheckEnvironmentFor,
};
