function finiteInteger(value, { fallback, min, max }) {
  const parsed = Number(value);
  if (!Number.isFinite(parsed)) return fallback;
  return Math.min(max, Math.max(min, Math.round(parsed)));
}

export function createWaveformDraftPayload(input = {}) {
  const prompt = String(input.prompt || '').trim();
  if (!prompt) throw new TypeError('请输入波形描述');
  return {
    prompt: prompt.slice(0, 200),
    name: String(input.name || '').trim().slice(0, 80),
    intensity: finiteInteger(input.intensity, { fallback: 28, min: 5, max: 60 }),
    points: finiteInteger(input.points, { fallback: 32, min: 8, max: 96 }),
  };
}

export function parseWaveformImport(value) {
  let parsed;
  try {
    parsed = JSON.parse(String(value || '').trim());
  } catch (_) {
    throw new TypeError('波形 JSON 格式无效');
  }
  const rows = Array.isArray(parsed) ? parsed : Array.isArray(parsed?.waveforms) ? parsed.waveforms : [parsed];
  if (!rows.length || rows.some((row) => !row || typeof row !== 'object' || Array.isArray(row))) {
    throw new TypeError('波形 JSON 必须是对象或对象数组');
  }
  return { waveforms: rows };
}
