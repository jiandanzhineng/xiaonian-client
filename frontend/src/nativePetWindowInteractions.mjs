function coordinate(event, name, fallback) {
  return Number.isFinite(event?.[name]) ? event[name] : Number(event?.[fallback] || 0);
}

function point(event) {
  return {
    x: coordinate(event, 'screenX', 'clientX'),
    y: coordinate(event, 'screenY', 'clientY'),
  };
}

export function keyboardDelta(event, step = 12) {
  const distance = event?.shiftKey ? step * 4 : step;
  if (event?.key === 'ArrowLeft') return { dx: -distance, dy: 0 };
  if (event?.key === 'ArrowRight') return { dx: distance, dy: 0 };
  if (event?.key === 'ArrowUp') return { dx: 0, dy: -distance };
  if (event?.key === 'ArrowDown') return { dx: 0, dy: distance };
  return null;
}

export function createNativePetWindowController({ bridge, requestFrame, cancelFrame } = {}) {
  const raf = requestFrame || globalThis.requestAnimationFrame || ((callback) => setTimeout(callback, 16));
  const caf = cancelFrame || globalThis.cancelAnimationFrame || clearTimeout;
  let active = null;
  let frame = null;
  let completedMove = false;
  let keyboardTail = Promise.resolve();

  function queueUpdate(interaction) {
    if (!interaction?.id || interaction.cancelled) return;
    const dx = Math.round(interaction.latest.x - interaction.start.x);
    const dy = Math.round(interaction.latest.y - interaction.start.y);
    const sequence = ++interaction.sequence;
    interaction.tail = interaction.tail.then(() => bridge.updatePetWindowInteraction({
      interactionId: interaction.id,
      sequence,
      dx,
      dy,
    })).catch(() => null);
  }

  function scheduleUpdate(interaction) {
    if (frame !== null || !interaction?.id) return;
    frame = raf(() => {
      frame = null;
      if (active === interaction) queueUpdate(interaction);
    });
  }

  async function finalize(interaction) {
    if (!interaction?.id || interaction.finalizing) return;
    interaction.finalizing = true;
    if (frame !== null) {
      caf(frame);
      frame = null;
    }
    if (!interaction.cancelled && interaction.moved) queueUpdate(interaction);
    await interaction.tail;
    await bridge.endPetWindowInteraction({
      interactionId: interaction.id,
      cancel: interaction.cancelled,
    }).catch(() => null);
    if (active === interaction) active = null;
  }

  function begin(event, input) {
    if (event?.button !== undefined && event.button !== 0) return false;
    if (typeof bridge?.beginPetWindowInteraction !== 'function') return false;
    const start = point(event);
    const interaction = {
      pointerId: event?.pointerId,
      start,
      latest: start,
      moved: false,
      ended: false,
      cancelled: false,
      id: '',
      sequence: 0,
      tail: Promise.resolve(),
      finalizing: false,
    };
    active = interaction;
    event?.currentTarget?.setPointerCapture?.(event.pointerId);
    event?.preventDefault?.();
    void Promise.resolve(bridge.beginPetWindowInteraction(input)).then((result) => {
      if (result?.ok !== true || !result.interactionId) {
        if (active === interaction) active = null;
        return;
      }
      interaction.id = result.interactionId;
      if (active !== interaction) {
        void bridge.endPetWindowInteraction({ interactionId: interaction.id, cancel: true }).catch(() => null);
        return;
      }
      if (interaction.ended) void finalize(interaction);
      else if (interaction.moved) scheduleUpdate(interaction);
    }).catch(() => {
      if (active === interaction) active = null;
    });
    return true;
  }

  function move(event) {
    if (!active || active.pointerId !== event?.pointerId || active.ended) return false;
    active.latest = point(event);
    const dx = active.latest.x - active.start.x;
    const dy = active.latest.y - active.start.y;
    if (Math.hypot(dx, dy) > 5) {
      active.moved = true;
      completedMove = true;
      scheduleUpdate(active);
    }
    return true;
  }

  function end(event, cancel = false) {
    if (!active || active.pointerId !== event?.pointerId || active.ended) return false;
    active.latest = point(event);
    active.ended = true;
    active.cancelled = cancel;
    completedMove = !cancel && active.moved;
    if (active.id) void finalize(active);
    return true;
  }

  function consumeCompletedMove() {
    const moved = completedMove;
    completedMove = false;
    return moved;
  }

  function nudge(input, delta) {
    if (!delta || typeof bridge?.beginPetWindowInteraction !== 'function') return Promise.resolve(false);
    keyboardTail = keyboardTail.then(async () => {
      const started = await bridge.beginPetWindowInteraction(input);
      if (started?.ok !== true || !started.interactionId) return false;
      const updated = await bridge.updatePetWindowInteraction({
        interactionId: started.interactionId,
        sequence: 1,
        dx: delta.dx,
        dy: delta.dy,
      });
      await bridge.endPetWindowInteraction({ interactionId: started.interactionId, cancel: updated?.ok !== true });
      return updated?.ok === true;
    }).catch(() => false);
    return keyboardTail;
  }

  return Object.freeze({ begin, move, end, consumeCompletedMove, nudge });
}
