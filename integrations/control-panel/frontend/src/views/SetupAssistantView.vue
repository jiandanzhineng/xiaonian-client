<template>
  <div
    ref="setupPageRef"
    class="setup-page"
    :class="{ 'webgl-glass-active': liquidGlassActive, 'webgl-cockpit-glass-active': cockpitGlassActive }"
    :data-external-theme="effectiveTheme"
  >
    <svg class="liquid-glass-filter" aria-hidden="true" focusable="false">
      <defs>
        <filter id="setup-liquid-glass-edge" x="-8%" y="-8%" width="116%" height="116%" color-interpolation-filters="sRGB">
          <feTurbulence type="fractalNoise" baseFrequency="0.018 0.012" numOctaves="2" seed="19" result="noise" />
          <feGaussianBlur in="noise" stdDeviation="2.4" result="soft-noise" />
          <feDisplacementMap in="SourceGraphic" in2="soft-noise" scale="2.2" xChannelSelector="R" yChannelSelector="G" />
        </filter>
      </defs>
    </svg>
    <header class="console-header">
      <div>
        <div class="console-header__eyebrow">DEVICE ACCESS</div>
        <h1>设备接入</h1>
      </div>
      <div class="console-header__actions">
        <el-tag :type="overallReadyTone" effect="plain" round>{{ overallReadyText }}</el-tag>
        <el-button plain class="theme-toggle" :title="themeToggleTitle" @click="toggleThemeMode">
          {{ themeToggleLabel }}
        </el-button>
        <el-button :loading="loading" @click="refreshAll">刷新</el-button>
      </div>
    </header>

    <el-alert v-if="pageError" :title="pageError" type="error" :closable="false" show-icon class="page-alert" />
    <el-alert v-if="notice.text" :title="notice.text" :type="notice.type" :closable="false" show-icon class="page-alert" />

    <section
      ref="flowDashboardRef"
      class="flow-dashboard"
      :data-tone="cockpitTone"
      role="status"
      aria-live="polite"
      aria-label="当前设备接入状态"
      @pointermove="handleCockpitPointerMove"
      @pointerleave="resetCockpitPointer"
    >
      <span class="flow-dashboard__glass-band" aria-hidden="true"></span>
      <span class="flow-dashboard__glass-specular" aria-hidden="true"></span>
      <span class="flow-dashboard__glass-rim" aria-hidden="true"></span>
      <div class="flow-dashboard__now">
        <span class="flow-dashboard__pulse" aria-hidden="true"></span>
        <div class="flow-dashboard__copy">
          <strong>{{ cockpitModeTitle }}</strong>
          <em>{{ cockpitModeHint }}</em>
        </div>
        <button
          type="button"
          class="flow-dashboard__device-pill"
          :data-tone="cockpitDeviceTone"
          :data-open="isFlowPanelOpen('device')"
          :title="controlFocusText"
          aria-label="打开顶部设备状态"
          @click="toggleFlowPanel('device')"
        >
          {{ cockpitDeviceCompactLabel }}
        </button>
      </div>
      <button type="button" class="flow-dashboard__tile flow-dashboard__tile--bars" :data-tone="cockpitOutputTone" :data-open="isFlowPanelOpen('output')" @click="toggleFlowPanel('output')">
        <span>输出</span>
        <strong>{{ cockpitOutputSummary }}</strong>
        <em>{{ cockpitOutputMeta }}</em>
        <i class="flow-dashboard__bar" aria-hidden="true">
          <b :style="{ width: liveStrengthPct + '%' }"></b>
          <b :style="{ width: liveShockPct + '%' }"></b>
        </i>
      </button>
      <button type="button" class="flow-dashboard__tile flow-dashboard__tile--sensor" :data-tone="cockpitSensorTone" :data-open="isFlowPanelOpen('sensor')" @click="toggleFlowPanel('sensor')">
        <span>感应</span>
        <div class="flow-dashboard__sensor-mini" aria-hidden="true">
          <i
            v-for="meter in sensorBatteryMeters"
            :key="`mini-${meter.id}`"
            :data-tone="meter.tone"
            :title="`${meter.label} ${meter.percent}`"
          >
            <b :style="{ height: meter.fill }"></b>
          </i>
        </div>
        <strong>{{ cockpitSensorCompactSummary }}</strong>
        <em>{{ cockpitSensorMeta }}</em>
      </button>
      <button type="button" class="flow-dashboard__tile" :data-tone="cockpitSafetyTone" :data-open="isFlowPanelOpen('safety')" @click="toggleFlowPanel('safety')">
        <span>安全</span>
        <strong>{{ cockpitSafetyCompactSummary }}</strong>
        <em>{{ cockpitSafetyMeta }}</em>
      </button>
      <div class="flow-dashboard__actions" aria-label="常用操作">
        <button type="button" class="flow-dashboard__ghost" :data-open="isFlowPanelOpen('commands')" @click="toggleFlowPanel('commands')">指令</button>
        <button type="button" class="flow-dashboard__stop" :disabled="busy === 'stop'" @click="stopAll">暂停</button>
      </div>
    </section>

    <transition name="flow-panel">
      <section
        v-if="flowPanelOpen"
        ref="flowPanelRef"
        class="flow-panel"
        :data-panel="flowPanelOpen"
        aria-live="polite"
        @pointermove="handleCockpitPointerMove"
        @pointerleave="resetCockpitPointer"
      >
        <template v-if="flowPanelOpen === 'device'">
          <div class="flow-panel__head">
            <span>设备状态</span>
            <strong>{{ cockpitDeviceCompactLabel }}</strong>
            <em>{{ controlFocusHeadline }} · {{ cockpitDeviceMeta }}</em>
          </div>
          <div v-if="activeDevice" class="flow-panel__device">
            <div class="flow-panel__device-card flow-panel__device-card--hero" :data-tone="activeDevice.connected ? 'ok' : 'idle'">
              <span>{{ activeDevice.connected ? '在线真机' : '离线真机' }}</span>
              <strong>{{ activeDeviceShortLabel }}</strong>
              <em class="mono">{{ activeDevice.id }}</em>
            </div>
            <div class="flow-panel__device-card" :data-tone="effectiveControlSource.state">
              <span>控制归属</span>
              <strong>{{ effectiveControlSource.ownerText }}</strong>
              <em>{{ controlFocusHeadline }}</em>
            </div>
            <div class="flow-panel__device-card" :data-tone="cockpitDeviceTone">
              <span>链路</span>
              <strong>{{ activeDeviceTransportLabel }}</strong>
              <em>电量 {{ activeDeviceBatteryLabel }}</em>
            </div>
            <div class="flow-panel__device-picker">
              <span>目标</span>
              <el-select
                v-if="devices.length > 1"
                v-model="activeDeviceId"
                size="small"
                class="flow-panel__device-select"
                :teleported="false"
                :disabled="activeDeviceLocked"
                :placeholder="activeDeviceLocked ? '运行中，先暂停再切换' : '选择真机'"
              >
                <el-option
                  v-for="dev in devices"
                  :key="dev.id"
                  :label="devicePickerLabel(dev)"
                  :value="dev.id"
                />
              </el-select>
              <strong v-else>{{ activeDeviceShortLabel }}</strong>
              <em>{{ activeDeviceLocked ? activeDeviceLockNote : '对话、玩法、感应和试运行都会落到这台真机。' }}</em>
            </div>
            <div class="flow-panel__device-actions">
              <el-button size="small" plain :disabled="!aiConfigReady" @click="quickChip('说下当前在线设备和当前状态')">概况</el-button>
              <el-button size="small" type="primary" plain :loading="busy === 'test-pulse'" :disabled="!activeDevice.connected" @click="testPulse">试运行</el-button>
            </div>
          </div>
          <div v-else class="flow-panel__device-empty">
            <span>尚无真机接入</span>
            <el-button size="small" type="primary" plain @click="openProvision">开始配对</el-button>
          </div>
        </template>

        <template v-else-if="flowPanelOpen === 'output'">
          <div class="flow-panel__head">
            <span>真机输出</span>
            <strong>{{ cockpitOutputSummary }}</strong>
            <em>{{ cockpitOutputMeta }}</em>
          </div>
          <div class="flow-panel__meter-grid">
            <div class="flow-panel__meter" :data-tone="liveStrengthTone">
              <span>震动</span>
              <strong>{{ liveStrength.value }}/{{ liveStrength.ceiling }}</strong>
              <i><b :style="{ width: liveStrengthPct + '%' }"></b></i>
              <em>{{ liveStrengthRouteLabel }}</em>
            </div>
            <div class="flow-panel__meter" :data-tone="liveShockTone">
              <span>电击</span>
              <strong>{{ liveShock.value }}/{{ liveShock.ceiling }}</strong>
              <i><b :style="{ width: liveShockPct + '%' }"></b></i>
              <em>{{ liveShockRouteLabel }}</em>
            </div>
            <div class="flow-panel__status" :data-tone="runtimePlayStatus.active ? 'play' : cockpitTone">
              <span>{{ runtimePlayStatus.active ? '玩法运行' : '控制模式' }}</span>
              <strong>{{ runtimePlayStatus.active ? runtimePlayStatus.title : cockpitModeTitle }}</strong>
              <em>{{ runtimePlayStatus.active ? cockpitModeHint : '普通对话由 AI NPC 自主导演；手动玩法启动后本地引擎接管。' }}</em>
            </div>
          </div>
        </template>

        <template v-else-if="flowPanelOpen === 'sensor'">
          <div class="flow-panel__head">
            <span>体感感应</span>
            <strong>{{ cockpitSensorSummary }}</strong>
            <em>{{ sensorRefreshLabel }}</em>
          </div>
          <div class="flow-panel__battery-grid">
            <div
              v-for="meter in sensorBatteryMeters"
              :key="`panel-${meter.id}`"
              class="sensor-battery-card sensor-battery-card--panel"
              :data-tone="meter.tone"
              :data-active="sensorAlive && meter.pct > 0"
            >
              <div class="sensor-battery-card__gauge" aria-hidden="true">
                <span class="sensor-battery-card__cap"></span>
                <span class="sensor-battery-card__shell">
                  <span class="sensor-battery-card__ticks"></span>
                  <span class="sensor-battery-card__fill" :style="{ height: meter.fill }"></span>
                </span>
              </div>
              <div class="sensor-battery-card__copy">
                <span>{{ meter.label }}</span>
                <strong>{{ meter.percent }}</strong>
                <em>原始 {{ meter.raw }} · 100%线 {{ meter.max }}</em>
              </div>
            </div>
            <div class="sensor-rail__tempo sensor-rail__tempo--panel" :data-live="sensorAlive ? 'true' : 'false'">
              <span>最近更新</span>
              <strong>{{ sensorLiveAgeLabel }}</strong>
              <em>{{ sensorRefreshLabel }}</em>
              <svg class="sensor-rail__spark" viewBox="0 0 100 24" preserveAspectRatio="none" aria-hidden="true"><polyline class="sensor-rail__spark--tt" :points="sparkPoints(ttHistory, maxScaleTt)" /><polyline class="sensor-rail__spark--sp" :points="sparkPoints(spHistory, maxScaleSp)" /></svg>
            </div>
          </div>
          <div class="flow-panel__calibration">
            <div class="flow-panel__calibration-head">
              <strong>校准</strong>
              <span>100%线：气压 {{ formatSensorValue(maxScaleSp) }} · 踮脚 {{ formatSensorValue(maxScaleTt) }}</span>
              <span v-if="playUsesPressureLoop" :data-tone="playStopGuideTone">{{ playStopRawSummary }}</span>
            </div>
            <div class="sensor-rail__scale-body sensor-rail__scale-body--panel">
              <label class="sensor-scale" :data-overflow="sensorOverflow(liveDisplay.sp, maxScaleSp)">
                <div class="sensor-scale__row">
                  <div class="sensor-scale__heading">
                    <span class="sensor-scale__name">气压通道</span>
                    <small>原始 {{ formatSensorValue(liveDisplay.sp) }} · 100% 线 {{ formatSensorValue(maxScaleSp) }}</small>
                  </div>
                  <div class="sensor-scale__pills">
                    <span class="sensor-scale__pill">{{ sensorPercentLabel(liveDisplay.sp, maxScaleSp) }}</span>
                    <span v-if="sensorOverflow(liveDisplay.sp, maxScaleSp)" class="sensor-scale__pill sensor-scale__pill--warn">超过100%</span>
                  </div>
                </div>
                <input class="sensor-scale__slider" type="range" min="20" max="500" step="0.1" v-model.number="maxScaleSp" :style="rangeVisualStyle(maxScaleSp, 20, 500, '#2d8cff', '#34c79a')" @input="scheduleSensorScale()" @change="saveSensorScale()" />
                <div class="sensor-scale__quick sensor-scale__quick--panel" aria-label="气压感应档位">
                  <button
                    v-for="preset in SENSOR_SCALE_PRESETS"
                    :key="`panel-sp-${preset.value}`"
                    type="button"
                    class="sensor-scale__preset sensor-scale__preset--panel"
                    :data-active="isSensorScalePresetActive(maxScaleSp, preset.value)"
                    @click="applySensorScalePreset('sp', preset.value)"
                  >
                    {{ preset.label }}
                  </button>
                </div>
              </label>
              <label class="sensor-scale" :data-overflow="sensorOverflow(liveDisplay.tt, maxScaleTt)">
                <div class="sensor-scale__row">
                  <div class="sensor-scale__heading">
                    <span class="sensor-scale__name">踮脚通道</span>
                    <small>原始 {{ formatSensorValue(liveDisplay.tt) }} · 100% 线 {{ formatSensorValue(maxScaleTt) }}</small>
                  </div>
                  <div class="sensor-scale__pills">
                    <span class="sensor-scale__pill">{{ sensorPercentLabel(liveDisplay.tt, maxScaleTt) }}</span>
                    <span v-if="sensorOverflow(liveDisplay.tt, maxScaleTt)" class="sensor-scale__pill sensor-scale__pill--warn">超过100%</span>
                  </div>
                </div>
                <input class="sensor-scale__slider" type="range" min="20" max="500" step="0.1" v-model.number="maxScaleTt" :style="rangeVisualStyle(maxScaleTt, 20, 500, '#2260a4', '#7c5cff')" @input="scheduleSensorScale()" @change="saveSensorScale()" />
                <div class="sensor-scale__quick sensor-scale__quick--panel" aria-label="踮脚感应档位">
                  <button
                    v-for="preset in SENSOR_SCALE_PRESETS"
                    :key="`panel-tt-${preset.value}`"
                    type="button"
                    class="sensor-scale__preset sensor-scale__preset--panel"
                    :data-active="isSensorScalePresetActive(maxScaleTt, preset.value)"
                    @click="applySensorScalePreset('tt', preset.value)"
                  >
                    {{ preset.label }}
                  </button>
                </div>
              </label>
            </div>
          </div>
        </template>

        <template v-else-if="flowPanelOpen === 'safety'">
          <div class="flow-panel__head">
            <span>小念安全上限</span>
            <strong>{{ cockpitSafetySummary }}</strong>
            <em>{{ cockpitSafetyMeta }}</em>
          </div>
          <div class="ceiling-drop ceiling-drop--panel">
            <div class="ceiling-drop__col">
              <span class="ceiling-drop__label">震动上限 {{ aiCeiling }}/255</span>
              <input class="ceiling-drop__slider" type="range" min="0" max="255" step="1" v-model.number="aiCeiling" :disabled="ceilingSaving" />
            </div>
            <div class="ceiling-drop__col ceiling-drop__col--shock">
              <span class="ceiling-drop__label">电击上限 {{ aiShockCeiling }}/255</span>
              <input class="ceiling-drop__slider ceiling-drop__slider--shock" type="range" min="0" max="255" step="1" v-model.number="aiShockCeiling" :disabled="ceilingSaving" />
            </div>
            <div class="ceiling-drop__col ceiling-drop__col--nums">
              <label class="ceiling-drop__field">时长<input class="ceiling-drop__num" type="number" min="200" max="30000" step="100" v-model.number="aiCeilingDuration" :disabled="ceilingSaving" /><small>ms</small></label>
              <label class="ceiling-drop__field">冷却<input class="ceiling-drop__num" type="number" min="200" max="60000" step="100" v-model.number="aiCeilingCooldown" :disabled="ceilingSaving" /><small>ms</small></label>
              <button type="button" class="ceiling-drop__reset" :disabled="ceilingSaving" @click="resetCeilingDirty">恢复</button>
              <button type="button" class="ceiling-rail__save" :disabled="ceilingSaving || !ceilingDirty" @click="saveCeiling">{{ ceilingSaving ? '保存中' : (ceilingDirty ? '保存安全上限' : '已生效') }}</button>
            </div>
            <p class="ceiling-drop__note">全局优先级最高：AI NPC、酒馆插件、本地玩法、试运行都会被这条上限钳住。</p>
          </div>
        </template>

        <template v-else-if="flowPanelOpen === 'commands'">
          <div class="flow-panel__head">
            <span>指令轨迹</span>
            <strong>{{ commandPanelSummary }}</strong>
            <em>{{ commandPanelMeta }}</em>
          </div>
          <div v-if="activeDeviceCommands.length > 0" class="flow-panel__command-grid" :data-tone="commandStats.fail > 0 || commandStats.legacyBurst ? 'warn' : 'ok'">
            <span>
              <em>通过率</em>
              <strong>{{ commandStats.successRate }}%</strong>
            </span>
            <span>
              <em>失败</em>
              <strong>{{ commandStats.fail }}</strong>
            </span>
            <span>
              <em>最近路线</em>
              <strong>{{ commandStats.latestRoute }}</strong>
            </span>
          </div>
          <ul v-if="activeDeviceCommands.length > 0" class="flow-panel__command-list">
            <li v-for="cmd in activeDeviceCommands.slice(0, 8)" :key="`panel-${cmd.id}`" class="command-row" :data-source="cmd.source" :data-status="cmd.status">
              <span class="command-row__time">{{ formatCommandTime(cmd.timestamp) }}</span>
              <span class="command-row__source">{{ commandSourceLabel(cmd.source) }}</span>
              <span class="command-row__route">{{ commandRouteLabel(commandRouteOf(cmd)) }}</span>
              <span class="command-row__action">{{ cmd.action }}</span>
              <span class="command-row__param">{{ commandParamLabel(cmd) }}</span>
              <span class="command-row__status" :data-state="cmd.status === 'failed' ? 'fail' : 'ok'">
                {{ cmd.status === 'failed' ? '失败' : '落地' }}
              </span>
            </li>
          </ul>
          <p v-else class="flow-panel__empty">还没有真机指令。对话、试运行、玩法或酒馆桥接触发后会在这里出现。</p>
        </template>
      </section>
    </transition>

    <div v-if="!setupHeroCompact || setupHeroLoading" ref="heroGlassRootRef" class="hero-glass-stage">
      <div class="liquid-scene liquid-scene--hero" aria-hidden="true"></div>
      <section
        ref="heroRef"
        class="console-hero"
        :data-compact="(setupHeroCompact || setupHeroLoading) ? 'true' : 'false'"
        @pointermove="handleHeroPointerMove"
        @pointerleave="resetHeroPointer"
      >
        <div class="hero-band" aria-hidden="true"></div>
        <div class="hero-specular" aria-hidden="true"></div>
        <div class="hero-rim" aria-hidden="true"></div>
        <div class="hero-host">
          <template v-if="setupHeroLoading">
            <div class="hero-compact hero-compact--loading">
              <div class="hero-compact__copy">
                <div class="hero-guide__kicker">SYNCING</div>
                <h2>正在读取本地状态</h2>
                <p>正在同步真机、模型和安全上限；这几秒先不把页面当成离线状态。</p>
              </div>
              <div class="hero-compact__chips" aria-label="读取中">
                <span class="hero-compact__chip" data-state="info">读取真机</span>
                <span class="hero-compact__chip" data-state="info">同步模型</span>
              </div>
            </div>
          </template>
          <template v-else-if="setupHeroCompact">
            <div class="hero-compact">
              <div class="hero-compact__copy">
                <div class="hero-guide__kicker">READY</div>
                <h2>真机已接入<span class="hero-tag">{{ heroTagText }}</span></h2>
                <p>{{ setupHeroCompactHint }}</p>
              </div>
              <div class="hero-compact__chips" aria-label="当前状态">
                <span class="hero-compact__chip" data-state="ok">在线 {{ onlineCount }} 台</span>
                <span class="hero-compact__chip" :data-state="readiness.strictAuditPass ? 'ok' : 'warn'">{{ readiness.strictAuditPass ? '真机验证已过' : '建议先试运行' }}</span>
                <span class="hero-compact__chip" :data-state="aiConfigReady ? 'ok' : 'warn'">{{ aiConfigReady ? '模型已保存' : '模型待保存' }}</span>
              </div>
              <div class="hero-actions hero-actions--compact">
                <el-button type="primary" @click="scrollToSection('setup-chat-card')">去设备精灵</el-button>
                <el-button plain @click="openProvision">重新配网</el-button>
              </div>
            </div>
          </template>
          <template v-else>
            <div class="hero-guide">
              <div class="hero-guide__kicker">SETUP FLOW</div>
              <h2>将设备接入本机<span class="hero-tag">{{ heroTagText }}</span></h2>
              <p>首次接入请使用蓝牙完成配对。配对完成后设备自动切换至局域网，以维持稳定连接；安全设置随配置同步生效，全程受控。</p>
              <div class="hero-actions">
                <el-button type="primary" @click="openProvision">
                  {{ recommendedDevice ? '重新配网' : '开始首次接入' }}
                </el-button>

              </div>
            </div>
            <div class="hero-metrics" aria-label="状态概览">
              <div class="metric-tile" :data-state="metricTone(0)">
                <div class="metric-tile__head">
                  <span class="metric-tile__label">在线设备</span>
                  <span class="metric-tile__status">{{ metricLabel(0) }}</span>
                </div>
                <strong>{{ onlineCount }} 台</strong>
                <em>{{ metricHint(0) }}</em>
              </div>
              <div class="metric-tile" :data-state="metricTone(1)">
                <div class="metric-tile__head">
                  <span class="metric-tile__label">桥接状态</span>
                  <span class="metric-tile__status">{{ metricLabel(1) }}</span>
                </div>
                <strong>{{ bridgeStatus.enabled ? '可用' : '待启用' }}</strong>
                <em>{{ metricHint(1) }}</em>
              </div>
              <div class="metric-tile" :data-state="metricTone(2)">
                <div class="metric-tile__head">
                  <span class="metric-tile__label">真机验证</span>
                  <span class="metric-tile__status">{{ metricLabel(2) }}</span>
                </div>
                <strong>{{ readiness.strictAuditPass ? '通过' : '待验证' }}</strong>
                <em>{{ metricHint(2) }}</em>
              </div>
              <div class="metric-tile" :data-state="metricTone(3)">
                <div class="metric-tile__head">
                  <span class="metric-tile__label">剧情模型</span>
                  <span class="metric-tile__status">{{ metricLabel(3) }}</span>
                </div>
                <strong>{{ aiConfigReady ? '已配置' : '待配置' }}</strong>
                <em>{{ metricHint(3) }}</em>
              </div>
            </div>
          </template>
        </div>

        <ol v-if="!setupHeroCompact && !setupHeroLoading" class="hero-stepper" :aria-label="`当前进度 ${currentFlowStep + 1} / ${heroFlowSteps.length}`">
          <li
            v-for="(step, idx) in heroFlowSteps"
            :key="step.title"
            class="hero-stepper__item"
            :data-state="stepState(idx)"
          >
            <span class="hero-stepper__dot" aria-hidden="true">
              <el-icon v-if="stepState(idx) === 'done'" :size="11"><component :is="step.icon" /></el-icon>
            </span>
            <span class="hero-stepper__label">{{ step.title }}</span>
            <span v-if="idx === currentFlowStep" class="hero-stepper__hint">{{ stepDesc(idx) }}</span>
            <span v-if="idx < heroFlowSteps.length - 1" class="hero-stepper__rail" aria-hidden="true" />
          </li>
        </ol>
      </section>
    </div>

    <section v-if="provisionExpanded" id="provision-flow" class="setup-provision">
      <ProvisionWizardView
        embedded
        :theme="effectiveTheme"
        @collapse="closeProvision"
        @provisioned="handleProvisioned"
        @return-to-access="handleProvisioned"
      />
    </section>

    <main class="console-grid console-grid--chat-first">
      <section id="setup-chat-card" class="console-card console-card--chat">
        <div class="console-card__head">
          <div>
            <div class="console-card__eyebrow">DEVICE COMPANION</div>
            <h2>设备精灵</h2>
          </div>
          <div class="head-actions">
            <el-tag :type="aiConfigReady ? 'success' : 'warning'" effect="plain" round>
              {{ aiConfigReady ? '在线 · 就绪' : '请先保存模型' }}
            </el-tag>
            <button type="button" class="tavern-entry-button" aria-label="打开酒馆" @click="handleSillyTavernEntry">
              <small>STORY</small>
              <span>打开酒馆</span>
            </button>
          </div>
        </div>
        <p class="chat-context">小念自由导演；手动玩法启动后，本地引擎接管真机。</p>

        <div class="play-strip" aria-label="本地玩法">
          <span class="play-strip__label">玩法</span>
          <el-select
            v-model="selectedPlayId"
            size="small"
            class="play-strip__select"
            :teleported="false"
            :disabled="basePlays.length === 0 || chatSending"
            placeholder="选择本地玩法"
          >
            <el-option
              v-for="p in basePlays"
              :key="p.id"
              :label="p.title"
              :value="p.id"
            />
          </el-select>
          <span class="play-strip__hint" :title="selectedPlay?.summary || ''">
            {{ selectedPlay?.summary || '手动玩法启动后，本地引擎控设备，小念配合剧情。' }}
          </span>
          <el-button
            round
            size="small"
            plain
            :loading="selectedPlayBusy"
            :disabled="!selectedPlay || !aiConfigReady || !activeDevice?.connected || chatSending"
            @click="triggerSelectedPlay"
          >
            开始玩法
          </el-button>
          <div class="play-strip__sensor-tools" :data-tone="sensorLiveTone" :data-alive="sensorAlive ? 'true' : 'false'" aria-label="玩法感应联动">
            <span class="play-strip__sensor-label">感应</span>
            <div class="sensor-strip__preset play-strip__sensor-preset">
              <el-select
                v-model="selectedSensorPresetId"
                size="small"
                class="sensor-strip__select"
                :teleported="false"
                :disabled="!activeDevice?.connected || sensorBusy !== ''"
                aria-label="选择玩法感应联动"
              >
                <el-option
                  v-for="preset in sensorSimulationPresets"
                  :key="preset.id"
                  :label="preset.label"
                  :value="preset.id"
                />
              </el-select>
              <button
                type="button"
                class="sensor-strip__button"
                :disabled="!activeDevice?.connected || sensorBusy !== ''"
                :aria-busy="sensorBusy === selectedSensorPreset.busyKey ? 'true' : 'false'"
                @click="applySelectedSensorPreset"
              >
                {{ sensorBusy === selectedSensorPreset.busyKey ? '触发中' : '触发' }}
              </button>
            </div>
            <button type="button" class="sensor-strip__button" :disabled="sensorBusy !== ''" @click="resetSensor">归零</button>
            <button type="button" class="sensor-strip__button sensor-strip__button--auto" :data-active="autoPilotEnabled ? 'true' : 'false'" :disabled="!aiConfigReady || !activeDevice?.connected || autoPilotBusy" :title="autoPilotButtonTitle" @click="toggleAutoPilot">
              {{ autoPilotBusy ? '锁定中' : autoPilotButtonText }}
            </button>
          </div>
        </div>

        <div v-if="livePlay.running" class="play-running" :data-loop="livePlay.looping">
          <div class="play-running__hero">
            <div class="play-running__identity">
              <span class="play-running__dot"></span>
              <div class="play-running__titleblock">
                <span class="play-running__eyebrow">玩法运行中</span>
                <span class="play-running__title">{{ livePlay.title }}</span>
              </div>
            </div>
            <div class="play-running__actions">
              <span class="play-running__loop" v-if="livePlay.looping">循环中</span>
              <button type="button" class="play-running__stop" @click="terminatePlay">停止玩法</button>
            </div>
          </div>
          <div class="play-running__mode-row">
            <span class="play-running__mode-chip play-running__mode-chip--owner" :title="playModeLabel">本地玩法接管 · AI配合剧情</span>
            <span class="play-running__mode-chip">真机 {{ playRuntimeDeviceLabel }}</span>
            <span class="play-running__mode-chip play-running__mode-chip--accent" :data-tone="playStopGuideTone">{{ playStopRawSummary }}</span>
          </div>
          <div class="play-running__stats">
            <div class="play-running__stat">
              <span class="play-running__stat-label">阶段</span>
              <strong class="play-running__stat-value">{{ livePlay.phaseIndex + 1 }}/{{ livePlay.totalPhases }}</strong>
              <small class="play-running__stat-note">{{ livePlay.phaseName }}</small>
            </div>
            <div class="play-running__stat">
              <span class="play-running__stat-label">当前强度</span>
              <strong class="play-running__stat-value">{{ livePlay.intensity }}/{{ livePlay.ceiling }}</strong>
              <small class="play-running__stat-note">{{ playIntensityPct.toFixed(1) }}%</small>
            </div>
            <div class="play-running__stat">
              <span class="play-running__stat-label">节拍</span>
              <strong class="play-running__stat-value">第 {{ livePlay.tick }} 拍</strong>
              <small class="play-running__stat-note">实时推进</small>
            </div>
            <div class="play-running__stat">
              <span class="play-running__stat-label">{{ playThresholdContextLabel }}</span>
              <strong class="play-running__stat-value">{{ playThresholdContextHeadline }}</strong>
              <small class="play-running__stat-note">{{ playThresholdContextNote }}</small>
            </div>
          </div>
          <div class="play-running__meter">
            <div class="play-running__bar-head">
              <span>强度进度</span>
              <strong>{{ playIntensityPct.toFixed(1) }}%</strong>
            </div>
            <div class="play-running__bar"><span class="play-running__fill" :style="{ width: playIntensityPct + '%' }"></span></div>
            <div class="play-running__meta">当前处于「{{ livePlay.phaseName }}」阶段，{{ playHoldWindowMeta }}</div>
          </div>
          <div class="play-running__statusline" :data-tone="playThresholdTone" :title="playThresholdText">
            <strong>{{ playSensorHeadline }}</strong>
            <span>{{ playRawGapSummary }}</span>
          </div>
          <div v-if="playUsesPressureLoop" class="play-running__stop-map play-running__stop-map--inline" :data-tone="playThresholdTone">
            <div class="play-running__stop-map-head">
              <div>
                <span>气压停止线</span>
                <strong>{{ playStopRawHeadline }}</strong>
              </div>
              <small>{{ playCriticalFormula }}</small>
            </div>
            <div class="play-running__stop-track" aria-hidden="true">
              <span class="play-running__stop-baseline" :style="{ left: playThresholdTrackBaselinePct + '%' }"></span>
              <span class="play-running__stop-current" :data-tone="playThresholdTone" :style="{ width: playThresholdTrackCurrentPct + '%' }"></span>
              <span class="play-running__stop-marker" :data-tone="playStopGuideTone" :data-overflow="playThresholdTrackOverflow" :style="{ left: playThresholdTrackStopPct + '%' }"></span>
            </div>
            <div class="play-running__stop-axis" aria-hidden="true">
              <span>0</span>
              <span>100%线 {{ playScaleRawHeadline }}</span>
            </div>
            <div class="play-running__stop-legend">
              <span>本底 {{ playBaselineRawHeadline }}</span>
              <span>当前 {{ playCurrentRawHeadline }} · {{ playCurrentPercentHeadline }}</span>
              <span :data-tone="playThresholdTone">{{ playRawGapHeadline }}</span>
            </div>
          </div>
          <div class="play-running__control-shelf">
            <div class="play-running__control-note">
              <span class="play-running__control-chip">拖动即生效</span>
              <span class="play-running__control-chip">{{ playHoldChipText }}</span>
              <span v-if="playCfgSaving" class="play-running__control-chip play-running__control-chip--busy">参数同步中</span>
              <span v-if="playCfgError" class="play-running__control-chip play-running__control-chip--danger" :title="playCfgError">同步失败</span>
            </div>
            <button
              type="button"
              class="play-running__advanced-toggle"
              :aria-expanded="playAdvancedOpen ? 'true' : 'false'"
              @click="playAdvancedOpen = !playAdvancedOpen"
            >
              <strong>{{ playAdvancedOpen ? '收起高级回路' : '展开高级回路' }}</strong>
              <small>{{ playAdvancedOpen ? '7 项细调已展开' : '保持窗口和底层节拍折叠在这里' }}</small>
            </button>
          </div>
          <div class="play-running__tunables">
            <label class="tunable tunable--play">
              <span class="play-running__tunable-copy"><strong>目标强度</strong><small>本地玩法要保持的目标档位。</small></span>
              <div class="play-running__sliderrow">
                <input class="play-running__slider" type="range" min="0" :max="Math.max(1, engineParams.ceiling)" step="1" v-model.number="engineParams.intent" :style="rangeVisualStyle(engineParams.intent, 0, Math.max(1, engineParams.ceiling), '#34c79a', '#2d8cff')" @input="schedulePlayConfig({ intentTarget: engineParams.intent })" />
                <i class="tunable__num">{{ engineParams.intent }}/{{ engineParams.ceiling }}</i>
              </div>
              <div class="play-running__micro-edit">
                <span>精调</span>
                <input
                  class="play-running__micro-input"
                  type="number"
                  min="0"
                  :max="Math.max(1, engineParams.ceiling)"
                  step="1"
                  v-model.number="engineParams.intent"
                  @input="schedulePlayConfig({ intentTarget: engineParams.intent })"
                />
                <small>步进 1</small>
              </div>
            </label>
            <label class="tunable tunable--play">
              <span class="play-running__tunable-copy"><strong>寸止阈值</strong><small>{{ playCriticalHint }}</small></span>
              <div class="play-running__sliderrow">
                <input class="play-running__slider" type="range" min="0" max="100" step="0.00001" v-model.number="engineParams.crit" :style="rangeVisualStyle(engineParams.crit, 0, 100, '#ffb24b', '#dc5a60')" @input="schedulePlayConfig({ criticalPressure: engineParams.crit })" />
                <i class="tunable__num">{{ engineParams.crit.toFixed(SENSOR_PERCENT_DIGITS) }}%</i>
              </div>
              <div class="play-running__micro-edit">
                <span>精调</span>
                <input
                  class="play-running__micro-input"
                  type="number"
                  min="0"
                  max="100"
                  step="0.00001"
                  v-model.number="engineParams.crit"
                  @input="schedulePlayConfig({ criticalPressure: engineParams.crit })"
                />
                <small>步进 0.00001</small>
              </div>
              <small v-if="playUsesPressureLoop" class="play-running__inline-hint">{{ playCriticalFormula }}</small>
              <div v-if="playUsesPressureLoop" class="play-running__threshold-explain" :data-tone="playThresholdTone">
                <span><strong>早停</strong>0%</span>
                <span>当前停止线 {{ playStopRawHeadline }}</span>
                <span><strong>晚停</strong>100%</span>
              </div>
            </label>
          </div>
          <transition name="play-running-advanced">
            <div v-if="playAdvancedOpen" class="play-running__advanced">
              <div class="play-running__diagnostics">
                <span class="play-running__diag">{{ playSensorHeadline }}</span>
                <span class="play-running__diag">{{ playSqueezeSummary }}</span>
                <span class="play-running__diag" :data-tone="playThresholdTone">{{ playRawGapSummary }}</span>
                <span class="play-running__diag" :data-tone="playThresholdTone">{{ playThresholdText }}</span>
              </div>
              <div class="play-running__advanced-head">
                <strong>高级回路细调</strong>
                <span>保持窗口和底层节拍放这里；主面板保留目标强度、寸止阈值和停止线地图。</span>
              </div>
              <div class="play-running__tunables play-running__tunables--advanced">
                <label class="tunable tunable--play">
                  <span class="play-running__tunable-copy"><strong>剧情保持窗口</strong><small>0 表示一直保持；大于 0 时，到时自动交回传感器节奏。</small></span>
                  <div class="play-running__sliderrow">
                    <input class="play-running__slider" type="range" min="0" max="8000" step="100" v-model.number="engineParams.holdMs" :style="rangeVisualStyle(engineParams.holdMs, 0, 8000, '#1d4ed8', '#7c3aed')" @input="schedulePlayConfig({ edgingHoldMs: engineParams.holdMs })" />
                    <i class="tunable__num">{{ playHoldWindowLabel }}</i>
                  </div>
                </label>
                <label class="tunable tunable--play">
                  <span class="play-running__tunable-copy"><strong>脱离阈值后停顿</strong><small>回落后至少空拍多久，才允许重新往上推。</small></span>
                  <div class="play-running__sliderrow">
                    <input class="play-running__slider" type="range" min="200" max="6000" step="100" v-model.number="engineParams.dwellMs" :style="rangeVisualStyle(engineParams.dwellMs, 200, 6000, '#0ea5e9', '#22c55e')" @input="schedulePlayConfig({ edgingDwellMs: engineParams.dwellMs })" />
                    <i class="tunable__num">{{ (engineParams.dwellMs/1000).toFixed(1) }}s</i>
                  </div>
                </label>
                <label class="tunable tunable--play">
                  <span class="play-running__tunable-copy"><strong>追到目标的速度</strong><small>越高越快贴近当前剧情强度，越低越绵密。</small></span>
                  <div class="play-running__sliderrow">
                    <input class="play-running__slider" type="range" min="1" max="60" step="0.1" v-model.number="engineParams.ramp" :style="rangeVisualStyle(engineParams.ramp, 1, 60, '#7c5cff', '#2d8cff')" @input="schedulePlayConfig({ intentRampRate: engineParams.ramp })" />
                    <i class="tunable__num">{{ engineParams.ramp.toFixed(1) }}/秒</i>
                  </div>
                </label>
                <label class="tunable tunable--play">
                  <span class="play-running__tunable-copy"><strong>回传后喘息</strong><small>保持窗口结束后，传感器回路先空拍多久再重新慢爬。</small></span>
                  <div class="play-running__sliderrow">
                    <input class="play-running__slider" type="range" min="0" max="12" step="0.1" v-model.number="engineParams.lowDelay" :style="rangeVisualStyle(engineParams.lowDelay, 0, 12, '#14b8a6', '#0ea5e9')" @input="schedulePlayConfig({ lowPressureDelay: engineParams.lowDelay })" />
                    <i class="tunable__num">{{ engineParams.lowDelay.toFixed(1) }}s</i>
                  </div>
                </label>
                <label class="tunable tunable--play">
                  <span class="play-running__tunable-copy"><strong>回传强度封顶</strong><small>交回传感器节奏后，自动慢爬最高只能推到这里。</small></span>
                  <div class="play-running__sliderrow">
                    <input class="play-running__slider" type="range" min="0" max="255" step="1" v-model.number="engineParams.maxI" :style="rangeVisualStyle(engineParams.maxI, 0, 255, '#f97316', '#ef4444')" @input="schedulePlayConfig({ maxMotorIntensity: engineParams.maxI })" />
                    <i class="tunable__num">{{ engineParams.maxI }}/255</i>
                  </div>
                </label>
                <label class="tunable tunable--play">
                  <span class="play-running__tunable-copy"><strong>慢爬速度</strong><small>交回传感器节奏后，每秒自动往上加多少强度。</small></span>
                  <div class="play-running__sliderrow">
                    <input class="play-running__slider" type="range" min="0" max="20" step="0.1" v-model.number="engineParams.gradual" :style="rangeVisualStyle(engineParams.gradual, 0, 20, '#10b981', '#22c55e')" @input="schedulePlayConfig({ gradualIncrease: engineParams.gradual })" />
                    <i class="tunable__num">{{ engineParams.gradual.toFixed(1) }}/秒</i>
                  </div>
                </label>
                <label class="tunable tunable--play">
                  <span class="play-running__tunable-copy"><strong>传感器敏感度</strong><small>同样的压力差会起得多猛；越高越容易把自动强度推上来。</small></span>
                  <div class="play-running__sliderrow">
                    <input class="play-running__slider" type="range" min="0.1" max="3" step="0.01" v-model.number="engineParams.sensitivity" :style="rangeVisualStyle(engineParams.sensitivity, 0.1, 3, '#a855f7', '#6366f1')" @input="schedulePlayConfig({ sensitivity: engineParams.sensitivity })" />
                    <i class="tunable__num">{{ engineParams.sensitivity.toFixed(2) }}x</i>
                  </div>
                </label>
              </div>
            </div>
          </transition>
        </div>
        <div class="chat-thread" ref="chatThreadRef">
          <p v-if="chatMessages.length === 0" class="chat-empty">暂无对话。点击上方操作或玩法，或在输入框内开始。</p>
          <div
            v-for="(msg, idx) in chatMessages"
            :key="idx"
            class="chat-bubble"
            :data-role="msg.role"
          >
            <span class="chat-bubble__role">{{ chatRoleLabel(msg.role) }}</span>
            <span class="chat-bubble__text">{{ displayChatContent(msg) }}</span>
          </div>
          <p v-if="chatSending" class="chat-bubble chat-bubble--pending" data-role="assistant">
            <span class="chat-bubble__role">精灵</span>
            <span class="chat-bubble__text">正在生成</span>
          </p>
        </div>

        <div class="chat-input-hint" aria-label="斜杠指令">
          <span class="chat-input-hint__label">斜杠：</span>
          <el-button link size="small" :disabled="!aiConfigReady || chatSending" @click="quickChip('/shock-off 我受不了了')">/shock-off 暂停</el-button>
          <el-button link size="small" :disabled="!aiConfigReady || chatSending" @click="terminatePlay">/stop-all 终止</el-button>
          <span class="chat-input-hint__note">输入框直接敲 /shock-off 也行（小念会立刻收手）。</span>
        </div>
        <div class="chat-input-row">
          <el-input
            v-model="chatDraft"
            type="textarea"
            :rows="2"
            :autosize="{ minRows: 2, maxRows: 5 }"
            placeholder="跟小念随便聊——撩她、调侃、聊剧情。她会自己看着办。也可以敲 /shock-off 暂停。"
            :disabled="!aiConfigReady || chatSending"
            @keydown.enter.exact.prevent="chatSend"
          />
          <div class="chat-actions">
            <el-button :disabled="chatMessages.length === 0 || chatSending" @click="chatClear">清空对话</el-button>
            <el-button type="primary" :loading="chatSending" :disabled="!aiConfigReady || !chatDraft.trim()" @click="chatSend">发送</el-button>
          </div>
        </div>
      </section>

      <section id="bridge-config-card" class="console-card console-card--bridge">
        <div class="console-card__head">
          <div>
            <div class="console-card__eyebrow">STORY BRIDGE</div>
            <h2>酒馆桥接</h2>
          </div>
          <el-tag :type="readiness.bridgeConfigured && readiness.bridgeEnabled ? 'success' : 'warning'" effect="plain" round>
            {{ readiness.bridgeConfigured && readiness.bridgeEnabled ? '已对齐' : '待配置' }}
          </el-tag>
        </div>

        <div class="bridge-section">
          <h3 class="bridge-section__title">桥接状态</h3>
          <div class="bridge-facts">
            <div><span>插件</span><strong>{{ bridge?.reachable ? '在线' : '离线' }}</strong></div>
            <div><span>桥接</span><strong>{{ bridgeStatus.enabled ? '已启用' : '尚未启用' }}</strong></div>
            <div><span>控制目标</span><strong class="mono">{{ bridgeSettings.defaultDeviceId || '—' }}</strong></div>
            <div><span>网关</span><strong :class="{ mono: true }">{{ bridgeSettings.gatewayUrl || '—' }}</strong></div>
          </div>
          <p class="bridge-section__hint" v-if="!bridge?.reachable">酒馆未启动。设备精灵与真机控制不受影响，可在「设备精灵」卡中正常对话与试运行。</p>
          <p class="bridge-section__hint" v-else>酒馆桥接插件在线；这里承接真机状态与模型配置，剧情会在酒馆内继续。</p>
        </div>

        <div class="bridge-divider" aria-hidden="true"></div>

        <div class="bridge-section" id="ai-config-card">
          <h3 class="bridge-section__title">剧情模型（设备精灵）</h3>
          <p class="bridge-section__hint">设备精灵使用您自己的 API Key，与酒馆配置相互独立。</p>
          <div v-if="!showAiConfigForm" class="model-summary" role="status" aria-label="当前剧情模型配置">
            <div class="model-summary__main">
              <span>当前模型</span>
              <strong>{{ aiModelSummary }}</strong>
              <em>API Key 已保存，页面不显示密钥内容。</em>
            </div>
            <el-button size="small" plain @click="aiConfigExpanded = true">修改模型</el-button>
          </div>
          <div v-else class="model-form">
            <el-select v-model="aiForm.provider" aria-label="模型服务" @change="onAiProviderChange">
              <el-option v-for="item in aiProviderOptions" :key="item.id" :label="item.label" :value="item.id" />
            </el-select>
            <el-input v-model="aiForm.model" :placeholder="selectedAiProvider.defaultModel || '模型名称'" @input="markAiDirty" />
            <div v-if="selectedAiProviderModels.length" class="model-candidates" role="list" aria-label="可选模型">
              <button
                v-for="m in selectedAiProviderModels"
                :key="m"
                type="button"
                class="model-chip"
                :class="{ active: aiForm.model === m }"
                @click="aiForm.model = m; markAiDirty()"
              >{{ m }}</button>
            </div>
            <el-input v-model="aiForm.apiKey" type="password" show-password placeholder="API Key" @input="markAiDirty" />
            <el-input v-if="selectedAiProvider.baseUrlField" v-model="aiForm.baseUrl" placeholder="兼容接口地址" @input="markAiDirty" />
          </div>
          <div class="bridge-section__actions bridge-section__actions--row">
            <span class="bridge-section__hint">{{ showAiConfigForm ? (aiConfig.apiKeySaved ? 'API Key 已安全保存；留空表示沿用现有密钥。' : '请填写 API Key 后保存。') : '模型已保存，设备精灵和自动闭环可直接使用。' }}</span>
            <el-button v-if="showAiConfigForm" type="primary" :loading="busy === 'save-ai'" @click="saveAiConfig">保存配置</el-button>
            <el-button v-if="showAiConfigForm && aiConfigReady && !aiFormDirty" plain @click="aiConfigExpanded = false">收起</el-button>
          </div>
        </div>

      </section>


    </main>

    <div class="setup-info-grid">
      <SetupInstallCard
        id="setup-install-card"
        :bridge="bridge"
        :readiness="readiness"
        @status-change="refreshAll(true)"
      />
      <SetupFaqCard class="setup-faq" />
    </div>

    <p class="setup-footer-tag">
      <span class="setup-footer-tag__dot" aria-hidden="true"></span>
      v{{ appVersion }} · Liquid Glass calibration
    </p>
  </div>
</template>

<script setup lang="ts">
import { LiquidGlass } from '@ybouane/liquidglass'
import { computed, nextTick, onMounted, onUnmounted, reactive, ref, watch } from 'vue'
import type { CSSProperties } from 'vue'
import { ElMessage } from 'element-plus'
import { Check, Monitor, Connection, Operation, Reading, VideoPlay } from '@element-plus/icons-vue'
import { useRoute, useRouter } from 'vue-router'
import ProvisionWizardView from './ProvisionWizardView.vue'
import SetupInstallCard from '../components/setup/SetupInstallCard.vue'
import SetupFaqCard from '../components/setup/SetupFaqCard.vue'

declare const __APP_VERSION__: string

const router = useRouter()
const route = useRoute()
const appVersion = typeof __APP_VERSION__ === 'string' ? __APP_VERSION__ : 'unknown'

// 设备精灵 · 剧本对话状态
const CHAT_SESSION_ID = 'setup'
const ACTIVE_DEVICE_SYNC_EVENT = 'cp:active-device-changed'
const ACTIVE_DEVICE_SYNC_SOURCE = 'setup-assistant'
type SensorSimulationPreset = {
  id: string
  label: string
  summary: string
  description: string
  kind: 'sphincterPressure' | 'tiptoePressure' | 'both'
  value: number
  busyKey: string
}
const SENSOR_SIMULATION_PRESETS: SensorSimulationPreset[] = [
  { id: 'sp-tight', label: '握紧', summary: '模拟握紧', description: '给气压通道注入 75，适合模拟突然收紧。', kind: 'sphincterPressure', value: 75, busyKey: 'sp-up' },
  { id: 'sp-relax', label: '放松', summary: '模拟放松', description: '给气压通道注入 8，适合模拟从紧绷回落。', kind: 'sphincterPressure', value: 8, busyKey: 'sp-relax' },
  { id: 'tt-up', label: '抬升', summary: '模拟抬升', description: '给踮脚压力注入 72，适合模拟踮脚发力。', kind: 'tiptoePressure', value: 72, busyKey: 'tt-up' },
  { id: 'tt-down', label: '落脚', summary: '模拟落脚', description: '给踮脚压力注入 5，适合模拟从抬脚回到静止。', kind: 'tiptoePressure', value: 5, busyKey: 'tt-down' },
  { id: 'dual', label: '双路联动', summary: '模拟双路联动', description: '同时给两路传感器注入 80，适合验证联动玩法与自动闭环。', kind: 'both', value: 80, busyKey: 'dual' },
]
const checkIcon = Check
const chatDraft = ref('')
const chatSending = ref(false)
type ChatMessage = { role: 'user' | 'assistant' | 'system'; content: string }
const chatMessages = ref<ChatMessage[]>([])
const basePlays = ref<Array<{ id: string; title: string; tag?: string; summary?: string; deviceMap?: any }>>([])
const selectedPlayId = ref('')
const selectedPlay = computed(() => basePlays.value.find((play) => play.id === selectedPlayId.value) || basePlays.value[0] || null)
const selectedPlayBusy = computed(() => !!selectedPlay.value && busy.value === 'play-' + selectedPlay.value.id)
const sensorBusy = ref<string>('')
const selectedSensorPresetId = ref(SENSOR_SIMULATION_PRESETS[0].id)
const sensorSnapshot = ref<{ sphincterPressure: number; tiptoePressure: number; lastUpdateAt: number } | null>(null)
let sensorPollTimer: number | null = null

const playBusyId = ref('')
const chatThreadRef = ref<HTMLElement | null>(null)
const deviceCommands = ref<Array<{ id: string; timestamp: string; source: string; deviceId: string; action: string; params: Record<string, any>; transport: string; status: string; note?: string }>>([])
const deviceCommandStats = ref<{ deviceId: string; stats: any } | null>(null)
const commandTimelineOpen = ref(false)

const NARRATIVE_DISPLAY_REPLACEMENTS: Array<[RegExp, string]> = [
  [/皮圈开始嗡嗡脉动/g, '收束感开始一阵阵加深'],
  [/嗡嗡脉动/g, '一阵阵加深'],
  [/塞子发出机械声/g, '输出节奏随之变化'],
  [/发出机械声/g, '节奏随之变化'],
  [/皮圈/g, '收束感'],
  [/肛塞/g, '设备'],
  [/塞子/g, '设备'],
  [/嗡嗡/g, '持续'],
  [/嗡/g, '持续'],
  [/脉动/g, '节奏变化'],
  [/机械声/g, '输出变化'],
]
const AUTO_SENSOR_TRIGGER_DISPLAY = '体感信号已变化，小念正在按当前状态推进剧情。'
const AUTO_SENSOR_TRIGGER_PATTERNS = [
  /自动[·・]传感器实时读数变化触发/,
  /sensor\s*读数刚变了/i,
  /体感信号刚变了/,
  /实时读数已变化，请按当前状态推进剧情/,
]

function normalizeUtilityPromptDisplay(value: unknown): string {
  const text = String(value ?? '').trim()
  return AUTO_SENSOR_TRIGGER_PATTERNS.some((pattern) => pattern.test(text))
    ? AUTO_SENSOR_TRIGGER_DISPLAY
    : text
}

function sanitizeNarrativeDisplay(value: unknown): string {
  let text = normalizeUtilityPromptDisplay(value)
  for (const [pattern, replacement] of NARRATIVE_DISPLAY_REPLACEMENTS) {
    text = text.replace(pattern, replacement)
  }
  return text.trim()
}

function normalizeChatMessage(message: any): ChatMessage {
  const role = message?.role === 'user' || message?.role === 'system' ? message.role : 'assistant'
  const content = role === 'user'
    ? String(message?.content ?? '')
    : sanitizeNarrativeDisplay(message?.content)
  return { role, content }
}

function displayChatContent(message: ChatMessage): string {
  return message.role === 'user'
    ? normalizeUtilityPromptDisplay(message.content)
    : sanitizeNarrativeDisplay(message.content)
}

function chatRoleLabel(role: ChatMessage['role']): string {
  if (role === 'user') return '我'
  if (role === 'system') return '状态'
  return '精灵'
}

function commandSourceLabel(source: string) {
  if (source === 'ai') return 'AI 角色'
  if (source === 'manual') return '手动'
  if (source === 'system') return '系统'
  if (source === 'bridge') return '酒馆'
  return source || '未知'
}

function commandParamLabel(cmd: any) {
  const params = cmd?.params || {}
  const value = params.value ?? params.capability?.value
  const duration = params.durationMs
  const cap = cmd?.action?.split('.')?.[0] || params.capability || ''
  if (value !== undefined && duration !== undefined) return `${cap} · ${value} / ${duration}ms`
  if (value !== undefined) return `${cap} · ${value}`
  return cap || '—'
}

const OUTPUT_COMMAND_NAMES = new Set(['set_output', 'stop_output', 'emergency_stop'])
function outputCommandsOf(commands: any[]): any[] {
  return (Array.isArray(commands) ? commands : []).filter((cmd) => OUTPUT_COMMAND_NAMES.has(String(cmd?.name || '')))
}
function commandResultFailed(cmd: any): boolean {
  const result = cmd?.result || {}
  return result?.ok === false || Boolean(result?.error)
}
function commandResultErrorText(cmd: any): string {
  const result = cmd?.result || {}
  const err = result?.error
  const text = typeof err === 'string' && err.trim()
    ? err
    : (typeof err?.message === 'string' && err.message.trim()
        ? err.message
        : (typeof result?.message === 'string' && result.message.trim() ? result.message : ''))
  if (!text) return ''
  return text.length > 90 ? `${text.slice(0, 89)}…` : text
}
function reflectOutputCommandDelivery(commands: any[], context = '本轮'): void {
  const outputs = outputCommandsOf(commands)
  if (!outputs.length) return
  const failed = outputs.filter(commandResultFailed)
  const okCount = outputs.length - failed.length
  if (failed.length === 0) {
    const message = `${context}真机指令已落地：${okCount}/${outputs.length}`
    chatMessages.value.push({ role: 'system', content: message })
    ElMessage.success(message)
    return
  }
  const firstError = commandResultErrorText(failed[0])
  const message = okCount > 0
    ? `${context}真机指令部分落地：成功 ${okCount}，失败 ${failed.length}${firstError ? `（${firstError}）` : ''}`
    : `${context}剧情已生成，但真机指令未落地${firstError ? `：${firstError}` : ''}`
  chatMessages.value.push({ role: 'system', content: message })
  ElMessage.warning(message)
}

function commandTimeMs(cmd: any) {
  const ms = new Date(String(cmd?.timestamp || '')).getTime()
  return Number.isFinite(ms) ? ms : 0
}

function isLegacyUnroutedSystemOutput(cmd: any) {
  const params = cmd?.params || {}
  return String(cmd?.source || '') === 'system'
    && String(cmd?.status || '') !== 'failed'
    && String(cmd?.action || '') === 'strength.set'
    && !String(params?.route || '').trim()
    && String(cmd?.note || '') === '低风险试运行'
}

function commandRouteOf(cmd: any) {
  if (isLegacyUnroutedSystemOutput(cmd)) return 'legacy-unrouted-system'
  const explicit = String(cmd?.params?.route || cmd?.route || '').trim()
  if (explicit) return explicit
  const note = String(cmd?.note || '')
  if (note.includes('本地玩法')) return 'game'
  if (note.includes('导演保持')) return 'director-hold'
  if (note.includes('导演台词')) return 'director-fallback'
  if (note.includes('AI导演') || note.includes('AI持续')) return 'director'
  if (note.includes('手动玩法')) return 'manual-play-shortcut'
  return ''
}

function commandRouteLabel(route: string) {
  if (route === 'game') return '玩法引擎'
  if (route === 'director') return 'AI导演'
  if (route === 'director-fallback') return '台词兜底'
  if (route === 'director-hold') return '保持心跳'
  if (route === 'manual-play-shortcut') return '玩法快捷'
  if (route === 'legacy-unrouted-system') return '未知持续源'
  return '试运行'
}

function formatCommandTime(ts: string) {
  if (!ts) return ''
  const d = new Date(ts)
  if (Number.isNaN(d.getTime())) return ts
  const hh = String(d.getHours()).padStart(2, '0')
  const mm = String(d.getMinutes()).padStart(2, '0')
  const ss = String(d.getSeconds()).padStart(2, '0')
  return `${hh}:${mm}:${ss}`
}

async function loadDeviceCommands(deviceId: string = String(activeDevice.value?.id || '').trim()) {
  try {
    const query = new URLSearchParams({ limit: '40' })
    if (deviceId) query.set('deviceId', deviceId)
    const res: any = await fetchJson('/api/device-spirit/commands?' + query.toString())
    if (Array.isArray(res?.commands)) deviceCommands.value = res.commands
    deviceCommandStats.value = res?.stats && typeof res.stats === 'object' ? { deviceId, stats: res.stats } : null
  } catch (_) { /* best-effort */ }
}

const summary = ref<any>(null)
const loading = ref(true)
const busy = ref('')
const pageError = ref('')
const notice = ref<{ text: string; type: 'success' | 'warning' | 'info' | 'error' }>({ text: '', type: 'info' })
const setupPageRef = ref<HTMLElement | null>(null)
const liquidGlassActive = ref(false)
const cockpitGlassActive = ref(false)
const flowDashboardRef = ref<HTMLElement | null>(null)
const flowPanelRef = ref<HTMLElement | null>(null)
const heroGlassRootRef = ref<HTMLElement | null>(null)
const heroRef = ref<HTMLElement | null>(null)
const provisionExpanded = ref(false)
type ThemeMode = 'light' | 'dark'
type ThemePreference = ThemeMode | 'system'
const THEME_PREF_KEY = 'st_iot_setup_theme'
const systemThemeMedia = window.matchMedia('(prefers-color-scheme: dark)')
function readThemePreference(): ThemePreference {
  try {
    const stored = localStorage.getItem(THEME_PREF_KEY)
    return stored === 'light' || stored === 'dark' ? stored : 'system'
  } catch (_) {
    return 'system'
  }
}
const themePreference = ref<ThemePreference>(readThemePreference())
const effectiveTheme = ref<ThemeMode>(
  themePreference.value === 'light' || themePreference.value === 'dark'
    ? themePreference.value
    : (systemThemeMedia.matches ? 'dark' : 'light'),
)
const themeToggleLabel = computed(() => effectiveTheme.value === 'dark' ? '浅色模式' : '深色模式')
const themeToggleTitle = computed(() => `切换到${effectiveTheme.value === 'dark' ? '浅色' : '深色'}显示`)

let timer: number | null = null
let liquidGlassRebuildTimer: number | null = null
let liquidGlassRequest = 0
let heroPointerFrame: number | null = null
let pendingHeroPointer: { x: number; y: number } | null = null
let liquidGlassInstances: Array<{ destroy: () => void }> = []
let themeObserver: MutationObserver | null = null

const EXTERNAL_THEME_ATTRIBUTES = [
  'data-darkreader-scheme',
  'data-theme',
  'data-color-scheme',
  'data-theme-mode',
  'data-color-mode',
]

const AI_PROVIDER_FALLBACKS = [
  { id: 'openai', label: 'OpenAI', defaultModel: 'gpt-4-turbo', models: ['gpt-4-turbo', 'gpt-4o', 'gpt-4o-mini', 'gpt-3.5-turbo'], baseUrlField: '', keyOptional: false },
  { id: 'openrouter', label: 'OpenRouter', defaultModel: 'openrouter/auto', models: ['openrouter/auto', 'anthropic/claude-3.5-sonnet', 'meta-llama/llama-3.1-405b-instruct', 'google/gemini-2.0-flash-exp:free'], baseUrlField: '', keyOptional: false },
  { id: 'deepseek', label: 'DeepSeek', defaultModel: 'deepseek-v4-flash', models: ['deepseek-v4-flash', 'deepseek-chat', 'deepseek-reasoner'], baseUrlField: '', keyOptional: false },
  { id: 'siliconflow', label: 'SiliconFlow', defaultModel: 'deepseek-ai/DeepSeek-V3', models: ['deepseek-ai/DeepSeek-V3', 'deepseek-ai/DeepSeek-V3-Flash', 'deepseek-ai/DeepSeek-R1', 'deepseek-ai/DeepSeek-V2.5', 'Qwen/Qwen2.5-72B-Instruct', 'Qwen/Qwen2.5-32B-Instruct'], baseUrlField: '', keyOptional: false },
  { id: 'aimlapi', label: 'AIMLAPI', defaultModel: 'chatgpt-4o-latest', models: ['chatgpt-4o-latest', 'gpt-4o', 'claude-3-5-sonnet-latest', 'gemini-2.0-flash'], baseUrlField: '', keyOptional: false },
  { id: 'xai', label: 'xAI', defaultModel: 'grok-3-beta', models: ['grok-3-beta', 'grok-2', 'grok-2-mini'], baseUrlField: '', keyOptional: false },
  { id: 'custom', label: '自定义兼容接口', defaultModel: '', models: [], baseUrlField: 'custom_url', keyOptional: true },
]

const readiness = computed(() => summary.value?.readiness || {})
const recommendedDevice = computed(() => summary.value?.recommendedDevice || null)
const devices = computed(() => summary.value?.devices || [])
const onlineCount = computed(() => devices.value.filter((d: any) => d.connected).length)
const bridge = computed(() => summary.value?.bridge || {})
const bridgeSettings = computed(() => bridge.value?.settings?.settings || {})
const bridgeStatus = computed(() => bridge.value?.status || {})
const bridgeDoctor = computed(() => bridge.value?.doctor || {})
const sillyTavernPluginInstalled = computed(() => {
  const files = bridge.value?.sillyTavern?.pluginFiles || {}
  return !!files.server && !!files.ui
})
const sillyTavernBridgeReady = computed(() => !!readiness.value.bridgeReachable || !!bridge.value?.reachable)
const aiConfig = computed(() => summary.value?.aiConfig || {})
const summaryAutoPilot = computed(() => summary.value?.autoPilot || null)
const summaryControllerHub = computed(() => summary.value?.controllerHub || null)
const summaryLocalPlay = computed(() => summary.value?.localPlay || null)
const aiProviderOptions = computed(() => {
  const providers = aiConfig.value?.providers
  return Array.isArray(providers) && providers.length ? providers : AI_PROVIDER_FALLBACKS
})
const aiForm = reactive({
  provider: 'openai',
  model: '',
  apiKey: '',
  baseUrl: '',
})
const aiFormDirty = ref(false)
const aiConfigExpanded = ref(false)
const selectedAiProviderModels = computed(() => (Array.isArray(selectedAiProvider.value?.models) ? selectedAiProvider.value.models : []))
const selectedAiProvider = computed(() =>
  aiProviderOptions.value.find((item: any) => item.id === aiForm.provider) || aiProviderOptions.value[0] || AI_PROVIDER_FALLBACKS[0],
)
const selectedAiProviderLabel = computed(() => String(selectedAiProvider.value?.label || selectedAiProvider.value?.id || aiForm.provider || '模型服务'))
const showAiConfigForm = computed(() => !aiConfigReady.value || aiConfigExpanded.value || aiFormDirty.value)
const aiModelSummary = computed(() => {
  const model = String(aiForm.model || aiConfig.value?.model || '').trim() || '未填写模型'
  return `${selectedAiProviderLabel.value} · ${model}`
})
const activeDeviceId = ref('')
type ControlChipState = 'on' | 'off' | 'info' | 'warn'
function controllerDeviceIdsOf(status: any): string[] {
  const many = Array.isArray(status?.owner?.deviceIds)
    ? status.owner.deviceIds.map((id: any) => String(id || '').trim()).filter(Boolean)
    : []
  if (many.length) return [...new Set(many)]
  const single = String(status?.owner?.deviceId || '').trim()
  return single ? [single] : []
}
function summarizeDeviceTargets(ids: string[] = []): string {
  const normalized = [...new Set(ids.map((id) => String(id || '').trim()).filter(Boolean))]
  if (!normalized.length) return ''
  const labels = normalized.map((id) => {
    const device = devices.value.find((item: any) => String(item?.id || '').trim() === id)
    return String(device?.name || device?.nickname || id)
  })
  if (labels.length === 1) return labels[0]
  if (labels.length === 2) return `${labels[0]} + ${labels[1]}`
  return `${labels[0]} 等 ${labels.length} 台`
}
function resolveRuntimeFocus(list: any[] = devices.value): { device: any | null; reason: string } {
  if (!Array.isArray(list) || list.length === 0) return { device: null, reason: '' }
  const candidates: Array<{ id: string; reason: string }> = []
  const pushCandidate = (id: any, reason: string) => {
    const nextId = String(id || '').trim()
    if (!nextId || candidates.some((item) => item.id === nextId)) return
    candidates.push({ id: nextId, reason })
  }

  if (livePlay.running) pushCandidate(livePlay.deviceId, 'play-stream')
  if (!livePlay.running && summaryLocalPlay.value?.running) pushCandidate(summaryLocalPlay.value?.deviceId, 'play-summary')
  if (autoPilotEnabled.value) pushCandidate(autoPilotDeviceId.value, 'autopilot-stream')
  if (!autoPilotEnabled.value && summaryAutoPilot.value?.enabled) pushCandidate(summaryAutoPilot.value?.deviceId, 'autopilot-summary')

  const controllerHub = summaryControllerHub.value || {}
  const bridgeOwned = !!(controllerHub?.activeBridgeSession?.active || controllerHub?.owner?.isBridgeSession)
  if (bridgeOwned) {
    for (const id of controllerDeviceIdsOf(controllerHub)) pushCandidate(id, 'bridge-session')
  }

  for (const candidate of candidates) {
    const matched = list.find((dev: any) => String(dev?.id || '').trim() === candidate.id && !!dev?.connected)
    if (matched) return { device: matched, reason: candidate.reason }
  }
  for (const candidate of candidates) {
    const matched = list.find((dev: any) => String(dev?.id || '').trim() === candidate.id)
    if (matched) return { device: matched, reason: candidate.reason }
  }
  return { device: null, reason: '' }
}
function pickPreferredControlDevice(list: any[] = devices.value) {
  if (!Array.isArray(list) || list.length === 0) return null
  const runtime = resolveRuntimeFocus(list)
  if (runtime.device) return runtime.device
  const recommendedId = String(recommendedDevice.value?.id || '').trim()
  const recommended = recommendedId
    ? list.find((dev: any) => String(dev?.id || '').trim() === recommendedId)
    : null
  if (recommended?.connected) return recommended
  const online = list.find((dev: any) => !!dev?.connected)
  if (online) return online
  if (recommended) return recommended
  return list[0] || null
}
const activeDevice = computed(() => {
  const list = devices.value
  const selectedId = String(activeDeviceId.value || '').trim()
  if (selectedId) {
    const selected = list.find((dev: any) => String(dev?.id || '').trim() === selectedId)
    if (selected) return selected
  }
  return pickPreferredControlDevice(list)
})
const sensorSimulationPresets = SENSOR_SIMULATION_PRESETS
const selectedSensorPreset = computed(() =>
  sensorSimulationPresets.find((preset) => preset.id === selectedSensorPresetId.value) || sensorSimulationPresets[0],
)
const runtimePlayStatus = computed(() => {
  const streamRunning = livePlay.running
  const summaryPlay = summaryLocalPlay.value
  const restoredRunning = !streamRunning && !!summaryPlay?.running
  const deviceId = String((streamRunning ? livePlay.deviceId : summaryPlay?.deviceId) || '').trim()
  const device = deviceId
    ? devices.value.find((item: any) => String(item?.id || '').trim() === deviceId) || null
    : null
  return {
    active: streamRunning || restoredRunning,
    running: streamRunning,
    restored: restoredRunning,
    deviceId,
    device,
    deviceConnected: !!device?.connected,
    deviceName: String(device?.name || device?.nickname || deviceId || ''),
    title: String((streamRunning ? livePlay.title : summaryPlay?.title) || '本地玩法').trim() || '本地玩法',
    playId: String((streamRunning ? livePlay.playId : summaryPlay?.playId) || '').trim(),
  }
})
const runtimeAutoPilotStatus = computed(() => {
  const summaryStatus = summaryAutoPilot.value
  const streamEnabled = autoPilotEnabled.value
  const restoredEnabled = !streamEnabled && !!summaryStatus?.enabled
  const active = streamEnabled || autoPilotBusy.value || restoredEnabled
  const deviceId = String(
    (streamEnabled || autoPilotBusy.value
      ? autoPilotDeviceId.value
      : summaryStatus?.deviceId) || '',
  ).trim()
  const device = deviceId
    ? devices.value.find((item: any) => String(item?.id || '').trim() === deviceId) || null
    : null
  const play = runtimePlayStatus.value
  const playDeviceId = String(play.deviceId || '').trim()
  const samePlayDevice = !!play.active && (!deviceId || !playDeviceId || deviceId === playDeviceId)
  const inferredYielding = active && samePlayDevice
  const yieldedPlay = summaryStatus?.yieldPlay || (inferredYielding
    ? { title: play.title, deviceId: play.deviceId, playId: play.playId }
    : null)
  return {
    active,
    enabled: streamEnabled || restoredEnabled,
    busy: autoPilotBusy.value,
    restored: restoredEnabled && !autoPilotBusy.value,
    deviceId,
    device,
    deviceConnected: !!device?.connected,
    deviceName: String(device?.name || device?.nickname || deviceId || '当前真机'),
    fireCount: streamEnabled ? autoPilotFireCount.value : Number(summaryStatus?.fireCount) || 0,
    yieldingToPlay: !!summaryStatus?.yieldingToPlay || inferredYielding,
    yieldPlay: yieldedPlay,
    yieldPlayTitle: String(yieldedPlay?.title || play.title || '本地玩法').trim() || '本地玩法',
  }
})
const controllerOwner = computed(() => summaryControllerHub.value?.owner || null)
const controllerOwnerDeviceIds = computed(() => {
  const owner = controllerOwner.value
  if (!owner) return []
  const many = Array.isArray(owner?.deviceIds)
    ? owner.deviceIds.map((id: any) => String(id || '').trim()).filter(Boolean)
    : []
  if (many.length) return [...new Set(many)]
  const single = String(owner?.deviceId || '').trim()
  return single ? [single] : []
})
const controllerOwnerDeviceLabel = computed(() => summarizeDeviceTargets(controllerOwnerDeviceIds.value))
const effectiveControlSource = computed<{
  kind: 'play' | 'autopilot' | 'bridge' | 'external' | 'panel' | 'idle'
  state: ControlChipState
  label: string
  ownerText: string
  deviceId: string
  deviceIds: string[]
  deviceLabel: string
}>(() => {
  const play = runtimePlayStatus.value
  if (play.active) {
    return {
      kind: 'play',
      state: play.running ? (play.deviceConnected ? 'on' : 'warn') : 'info',
      label: play.running ? '玩法接管中' : '玩法恢复中',
      ownerText: play.title || '本地玩法',
      deviceId: play.deviceId,
      deviceIds: play.deviceId ? [play.deviceId] : [],
      deviceLabel: play.deviceName,
    }
  }

  const autoRuntime = runtimeAutoPilotStatus.value
  if (autoRuntime.active) {
    return {
      kind: 'autopilot',
      state: autoRuntime.busy ? 'info' : (autoRuntime.deviceConnected ? 'on' : 'warn'),
      label: autoRuntime.busy ? '闭环切换中' : (!autoRuntime.deviceId ? '闭环待绑定' : (autoRuntime.restored ? '自动闭环恢复中' : '自动闭环接管')),
      ownerText: '小念自动闭环',
      deviceId: autoRuntime.deviceId,
      deviceIds: autoRuntime.deviceId ? [autoRuntime.deviceId] : [],
      deviceLabel: autoRuntime.deviceName,
    }
  }

  const owner = controllerOwner.value
  if (owner) {
    const ownerChannel = String(owner?.channel || '').trim()
    const isBridgeOwner = !!owner?.isBridgeSession
    return {
      kind: isBridgeOwner ? 'bridge' : (ownerChannel === 'control-panel' ? 'panel' : 'external'),
      state: isBridgeOwner ? 'warn' : 'info',
      label: isBridgeOwner ? '外部桥接接管' : '最近活跃控制',
      ownerText: String(owner?.label || owner?.clientId || ownerChannel || '外部控制会话'),
      deviceId: String(owner?.deviceId || '').trim(),
      deviceIds: controllerOwnerDeviceIds.value,
      deviceLabel: controllerOwnerDeviceLabel.value,
    }
  }

  return {
    kind: 'idle',
    state: activeDevice.value?.connected ? 'info' : 'off',
    label: activeDevice.value?.connected ? '手动待命' : '等待真机',
    ownerText: '当前页面',
    deviceId: String(activeDevice.value?.id || '').trim(),
    deviceIds: activeDevice.value?.id ? [String(activeDevice.value.id)] : [],
    deviceLabel: String(activeDevice.value?.name || activeDevice.value?.nickname || ''),
  }
})
const controlFocusTone = computed<ControlChipState>(() => {
  const source = effectiveControlSource.value
  if (source.kind === 'idle') return activeDevice.value?.connected ? 'info' : 'off'
  return source.state
})
const controlFocusHeadline = computed(() => {
  const source = effectiveControlSource.value
  if (source.kind === 'play') return runtimePlayStatus.value.running ? '剧情输出中' : '刷新后恢复'
  if (source.kind === 'autopilot') {
    if (runtimeAutoPilotStatus.value.busy) return '准备锁定'
    return runtimeAutoPilotStatus.value.restored ? '感应恢复中' : '体感驱动中'
  }
  if (source.kind === 'bridge') return '外部会话优先'
  if (source.kind === 'external' || source.kind === 'panel') return '最近有外部操作'
  if (!activeDevice.value?.connected) return '等待在线'
  return '可手动试运行'
})
const controlFocusText = computed(() => {
  const source = effectiveControlSource.value
  if (source.kind === 'play') {
    if (runtimePlayStatus.value.running) {
      return `${source.ownerText} 正在控制 ${source.deviceLabel || '当前真机'}，试运行、设备切换和自动闭环都会先让位给玩法会话。`
    }
    return `刷新后已识别到 ${source.ownerText} 仍绑定 ${source.deviceLabel || '当前真机'}；玩法流一恢复，这里会继续按该真机回放状态。`
  }
  if (source.kind === 'autopilot') {
    if (!source.deviceId) {
      return '自动闭环已开启，但后端暂未返回绑定真机；等待状态自愈重新绑定在线设备，期间先不要把这次运行当成有效输出测试。'
    }
    if (runtimeAutoPilotStatus.value.busy) {
      return `自动闭环正在重新锁定 ${source.deviceLabel || '当前真机'}，这段时间先禁止切换，避免体感信号和输出串台。`
    }
    if (runtimeAutoPilotStatus.value.restored) {
      return `刷新后已恢复自动闭环运行态；下一次有效体感信号会继续驱动 ${source.deviceLabel || '当前真机'} 推进剧情和真机输出。`
    }
    return `当前由体感信号驱动小念控制 ${source.deviceLabel || '当前真机'}；已触发 ${runtimeAutoPilotStatus.value.fireCount} 次。`
  }
  if (source.kind === 'bridge') {
    return `${source.ownerText} 正在占用 ${source.deviceLabel || '真机'}。如果要在本页接管，请先停下外部桥接剧情或玩法。`
  }
  if (source.kind === 'external' || source.kind === 'panel') {
    return `${source.ownerText} 最近操作过 ${source.deviceLabel || '当前真机'}。当前页面的试运行、滑块和玩法会优先跟随实时运行态。`
  }
  if (!activeDevice.value?.connected) return '请先接入一台在线真机；接入后当前页面的试运行、剧情和传感器玩法都会落到它上面。'
  return `当前没有玩法、自动闭环或外部桥接占用；试运行、剧情触发和上限滑块都会直接控制 ${activeDevice.value?.name || activeDevice.value?.id || '当前真机'}。`
})
const controlSourceSignature = computed(() => {
  const source = effectiveControlSource.value
  return [
    source.kind,
    source.state,
    source.ownerText,
    source.deviceIds.join(','),
    runtimePlayStatus.value.running ? 'play-stream' : (runtimePlayStatus.value.restored ? 'play-summary' : ''),
    runtimeAutoPilotStatus.value.busy ? 'autopilot-busy' : (runtimeAutoPilotStatus.value.enabled ? 'autopilot-on' : ''),
  ].join('|')
})
const activeDeviceCommands = computed(() => {
  const targetId = String(activeDevice.value?.id || '').trim()
  if (!targetId) return deviceCommands.value
  return deviceCommands.value.filter((cmd) => String(cmd?.deviceId || '').trim() === targetId)
})
const commandStats = computed(() => {
  const list = activeDeviceCommands.value
  const total = list.length
  const targetId = String(activeDevice.value?.id || '').trim()
  const statsBundle = deviceCommandStats.value
  const serverStats = statsBundle && statsBundle.deviceId === targetId ? statsBundle.stats : null
  if (serverStats && Number(serverStats.total) === total) {
    const legacyBurst = serverStats.legacyBurst === true
    return {
      total,
      ok: Number(serverStats.ok) || 0,
      fail: Number(serverStats.fail) || 0,
      legacyBurst,
      successRate: Number(serverStats.successRate) || 0,
      latestRoute: String(serverStats.latestRouteLabel || commandRouteLabel(String(serverStats.latestRoute || ''))),
      latestNote: String(serverStats.latestNote || '最近一次真机指令来源').trim(),
    }
  }
  const ok = list.filter((cmd) => cmd?.status !== 'failed').length
  const fail = Math.max(0, total - ok)
  const latest = list[0] || null
  const legacyRecent = list
    .slice(0, 10)
    .filter(isLegacyUnroutedSystemOutput)
    .map(commandTimeMs)
    .filter((ms) => ms > 0)
  const newestLegacy = legacyRecent.length ? Math.max(...legacyRecent) : 0
  const oldestLegacy = legacyRecent.length ? Math.min(...legacyRecent) : 0
  const legacyBurst = legacyRecent.length >= 4
    && newestLegacy > 0
    && Date.now() - newestLegacy < 10000
    && newestLegacy - oldestLegacy < 6000
  return {
    total,
    ok,
    fail,
    legacyBurst,
    successRate: total ? Number(((ok / total) * 100).toFixed(1)) : 0,
    latestRoute: legacyBurst ? '未知持续源' : commandRouteLabel(commandRouteOf(latest)),
    latestNote: legacyBurst
      ? '检测到旧进程或未知系统源持续写入无 route 的 strength.set；重启后端后应显示明确路线。'
      : String(latest?.note || '最近一次真机指令来源').trim(),
  }
})
const commandPanelSummary = computed(() => {
  if (!activeDeviceCommands.value.length) return '等待落地'
  return `${commandStats.value.successRate}% · ${commandStats.value.total} 条`
})
const commandPanelMeta = computed(() => {
  if (!activeDeviceCommands.value.length) return '对话、酒馆、玩法触发后自动记录'
  if (commandStats.value.fail > 0) return `${commandStats.value.fail} 条失败 · ${commandStats.value.latestRoute}`
  return `${commandStats.value.latestRoute} · ${commandStats.value.latestNote}`
})
const aiConfigReady = computed(() => {
  const provider = String(aiConfig.value?.provider || '')
  const hasModel = String(aiConfig.value?.model || '').trim().length > 0
  const functionCalling = aiConfig.value?.functionCalling === true

  if (provider === 'custom') {
    return hasModel && String(aiConfig.value?.baseUrl || '').trim().length > 0 && functionCalling
  }

  return hasModel && !!aiConfig.value?.apiKeySaved && functionCalling
})
const setupHeroLoading = computed(() => !summary.value && loading.value)
const setupHeroCompact = computed(() => !provisionExpanded.value && onlineCount.value > 0)
const setupHeroCompactHint = computed(() => {
  if (!aiConfigReady.value) return '真机在线了。下一步只需要保存剧情模型，然后就能让 AI NPC 对话控设备；重新配网先收起来。'
  if (!readiness.value.strictAuditPass) return '真机在线、模型已就绪。建议先做一次低风险试运行，再开始对话或自动闭环。'
  return '真机和模型都准备好了。普通对话/自动闭环由 AI 自主导演；手动玩法由本地引擎接管。'
})
const aiConfigStatusText = computed(() => aiConfigReady.value ? '已保存' : '待填写')
const aiConfigTagType = computed(() => aiConfigReady.value ? 'success' : 'warning')
const coreControlReady = computed(() => readiness.value.deviceReady && aiConfigReady.value)
const overallReadyText = computed(() => {
  if (setupHeroLoading.value) return '读取中'
  if (coreControlReady.value) return '真机可用'
  return readiness.value.installReadyWithoutModel ? '基本就绪' : '还差几步'
})
const overallReadyTone = computed(() => {
  if (setupHeroLoading.value) return 'info'
  return (coreControlReady.value || readiness.value.installReadyWithoutModel) ? 'success' : 'warning'
})
const currentFlowStep = computed(() => {
  if (!readiness.value.deviceReady) return 0
  if (!readiness.value.gatewayReady) return 1
  if (!readiness.value.bridgeConfigured || !readiness.value.bridgeEnabled || !readiness.value.strictAuditPass) return 2
  if (!aiConfigReady.value) return 3
  return 4
})

const heroFlowSteps = [
  { title: '启动终端', desc: '本服务已就绪',         icon: Monitor },
  { title: '接入真机', desc: '设备在线',             icon: Connection },
  { title: '真机验证', desc: '试运行 / 接入酒馆',       icon: Operation },
  { title: '剧情模型', desc: 'API Key & 模型名',     icon: Reading },
  { title: '开始剧情', desc: '打开酒馆',             icon: VideoPlay },
]

function stepDesc(idx: number): string {
  if (idx === 2) {
    return bridge.value?.reachable ? '发送试运行' : '试运行 / 接入酒馆'
  }
  return heroFlowSteps[idx]?.desc || ''
}

const heroTagText = computed(() => {
  if (recommendedDevice.value?.connected) return '已连接'
  if (readiness.value.deviceReady) return '待配对'
  return '待接入'
})

function metricTone(idx: number): 'ok' | 'warn' | 'idle' {
  if (idx === 0) return onlineCount.value > 0 ? 'ok' : 'idle'
  if (idx === 1) return bridge.value?.reachable ? (bridgeStatus.value?.enabled ? 'ok' : 'warn') : 'idle'
  if (idx === 2) return readiness.value.strictAuditPass ? 'ok' : 'warn'
  if (idx === 3) return aiConfigReady.value ? 'ok' : 'warn'
  return 'idle'
}

function metricHint(idx: number): string {
  if (idx === 0) return onlineCount.value > 0 ? '设备已上线' : '请先接入设备'
  if (idx === 1) return bridgeStatus.value?.enabled ? '桥接已启用' : '请启用桥接'
  if (idx === 2) return readiness.value.strictAuditPass ? '已通过试运行' : '请完成真机验证'
  if (idx === 3) return aiConfigReady.value ? '模型与密钥已保存' : '请填写您的模型与密钥'
  return ''
}

function metricLabel(idx: number): string {
  const tone = metricTone(idx)
  if (tone === 'ok') return '已就绪'
  if (tone === 'warn') return '待处理'
  return '未启用'
}
const activeDeviceLocked = computed(() => livePlay.running || autoPilotEnabled.value || autoPilotBusy.value || !!playBusyId.value)
const activeDeviceLockNote = computed(() => {
  if (livePlay.running) {
    return `玩法正在驱动 ${activeDevice.value?.name || activeDevice.value?.id || '当前真机'}，暂不允许切换，避免把旧会话串到新设备。`
  }
  if (autoPilotEnabled.value) {
    if (!String(autoPilotDeviceId.value || '').trim()) return '自动闭环已开启，正在重新绑定在线真机；完成后再切换设备。'
    return `自动闭环当前绑定 ${autoPilotDeviceName.value || activeDevice.value?.name || activeDevice.value?.id || '当前真机'}，切换已锁定，避免体感信号和输出串台。`
  }
  if (autoPilotBusy.value) return '自动闭环正在切换控制目标，请稍候。'
  if (playBusyId.value) return '玩法正在准备接管当前真机，请稍候再切换。'
  return '主页面所有试运行、剧情、自动闭环、传感器上限都将作用在这台真机。'
})

function syncActiveDeviceSelection() {
  const currentId = String(activeDeviceId.value || '').trim()
  const runtime = resolveRuntimeFocus(devices.value)
  const runtimeId = String(runtime.device?.id || '').trim()
  if (runtimeId) {
    if (runtimeId !== currentId) activeDeviceId.value = runtimeId
    return
  }
  if (currentId && devices.value.some((dev: any) => String(dev?.id || '').trim() === currentId)) return
  activeDeviceId.value = String(pickPreferredControlDevice(devices.value)?.id || '')
}

function compactDeviceName(device: any): string {
  const name = String(device?.name || device?.nickname || device?.id || '未命名设备').trim()
  const tail = name.match(/([a-z0-9]{4})$/i)?.[1]
  if (tail && name.length > 10) return `设备-${tail}`
  return name.length > 12 ? `${name.slice(0, 7)}...${name.slice(-4)}` : name
}

function devicePickerLabel(device: any) {
  const name = compactDeviceName(device)
  const state = device?.connected ? '在线' : '离线'
  const transport = String(device?.transport || device?.data?.transport || '').trim()
  return transport ? `${name} · ${state} · ${transport.toUpperCase()}` : `${name} · ${state}`
}

function syncActiveDeviceFromRuntime(deviceId: string, source: string = 'runtime') {
  const nextId = String(deviceId || '').trim()
  if (!nextId || nextId === String(activeDeviceId.value || '').trim()) return
  if (!devices.value.some((dev: any) => String(dev?.id || '').trim() === nextId)) return
  activeDeviceId.value = nextId
  if (source === 'autopilot-status') {
    setNotice(`自动闭环已继续绑定到真机 ${nextId}。`, 'info')
  }
}

function broadcastActiveDevice(deviceId: string, reason: string = 'selection') {
  const nextId = String(deviceId || '').trim()
  try {
    window.dispatchEvent(new CustomEvent(ACTIVE_DEVICE_SYNC_EVENT, {
      detail: {
        deviceId: nextId,
        source: ACTIVE_DEVICE_SYNC_SOURCE,
        reason,
      },
    }))
  } catch {}
}

function handleExternalActiveDevice(event: Event) {
  const detail = (event as CustomEvent<any>)?.detail || {}
  if (detail.source === ACTIVE_DEVICE_SYNC_SOURCE) return
  const nextId = String(detail.deviceId || '').trim()
  if (!nextId || nextId === String(activeDeviceId.value || '').trim()) return
  if (!devices.value.some((dev: any) => String(dev?.id || '').trim() === nextId)) return
  if (activeDeviceLocked.value && !['autopilot-status', 'play-stream'].includes(String(detail.source || ''))) return
  activeDeviceId.value = nextId
}

function stepState(idx: number): 'done' | 'active' | 'pending' {
  if (currentFlowStep.value < 0) return 'pending'
  if (idx < currentFlowStep.value) return 'done'
  if (idx === currentFlowStep.value) return 'active'
  return 'pending'
}


function setNotice(msg: string, type: 'success' | 'warning' | 'info' | 'error' = 'info') {
  notice.value = { text: msg, type }
}

function getApiError(data: any, status: number) {
  if (typeof data?.error?.message === 'string' && data.error.message.trim()) return data.error.message
  if (typeof data?.message === 'string' && data.message.trim()) return data.message
  if (typeof data?.error === 'string' && data.error.trim()) return data.error
  return `请求失败（HTTP ${status}）`
}

async function fetchJson<T>(url: string, init?: RequestInit) {
  const res = await fetch(url, init)
  const contentType = res.headers.get('content-type') || ''
  const isJson = contentType.includes('application/json')
  const payload = isJson ? await res.json().catch(() => null) : await res.text().catch(() => '')
  if (!res.ok) throw new Error(getApiError(payload, res.status))
  return payload as T
}

function apiPost(url: string, body: Record<string, any> | null) {
  return fetchJson(url, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(body || {}),
  })
}

function syncAiFormFromSummary(force = false) {
  if (!force && aiFormDirty.value) return

  const provider = String(aiConfig.value?.provider || 'openai')
  const providerMeta = aiProviderOptions.value.find((item: any) => item.id === provider) || AI_PROVIDER_FALLBACKS[0]

  aiForm.provider = provider
  aiForm.model = String(aiConfig.value?.model || providerMeta?.defaultModel || '')
  aiForm.baseUrl = String(aiConfig.value?.baseUrl || '')
  aiForm.apiKey = ''
  aiFormDirty.value = false
}

function markAiDirty() {
  aiFormDirty.value = true
}

function onAiProviderChange(providerId: string) {
  const providerMeta = aiProviderOptions.value.find((item: any) => item.id === providerId) || AI_PROVIDER_FALLBACKS[0]
  aiForm.provider = providerId
  const candidates = Array.isArray(providerMeta?.models) ? providerMeta.models : []
  const currentModel = String(aiForm.model || '').trim()
  aiForm.model = (candidates.length && currentModel && !candidates.includes(currentModel))
    ? String(providerMeta?.defaultModel || candidates[0] || '')
    : String(providerMeta?.defaultModel || currentModel || '')
  aiForm.baseUrl = providerMeta?.baseUrlField ? aiForm.baseUrl : ''
  markAiDirty()
}

function scrollToSection(id: string) {
  document.getElementById(id)?.scrollIntoView({ behavior: 'smooth', block: 'center' })
}

type FlowPanel = 'device' | 'output' | 'sensor' | 'safety' | 'commands'
const flowPanelOpen = ref<FlowPanel | ''>('')
function toggleFlowPanel(panel: FlowPanel) {
  flowPanelOpen.value = flowPanelOpen.value === panel ? '' : panel
}
function isFlowPanelOpen(panel: FlowPanel) {
  return flowPanelOpen.value === panel
}

async function openProvision() {
  provisionExpanded.value = true
  if (route.query.step !== 'provision') {
    await router.replace({ path: '/setup', query: { ...route.query, step: 'provision' } })
  }
  await nextTick()
  document.getElementById('provision-flow')?.scrollIntoView({ behavior: 'smooth', block: 'start' })
}

async function closeProvision() {
  provisionExpanded.value = false
  if (route.query.step === 'provision') {
    const { step: _step, ...query } = route.query
    await router.replace({ path: '/setup', query })
  }
}

async function handleProvisioned() {
  await refreshAll(true, true)
  scrollToSection('setup-chat-card')
}

function handleSillyTavernEntry() {
  if (!sillyTavernBridgeReady.value) {
    scrollToSection('setup-install-card')
    const message = sillyTavernPluginInstalled.value
      ? '请先启动或重启酒馆，让桥接插件在线后再打开。'
      : '请先按下方步骤部署酒馆插件，部署完成后再启动酒馆。'
    setNotice(message, 'warning')
    ElMessage.warning(message)
    return
  }
  void openSillyTavern()
}

async function refreshAll(silent = false, forceAiSync = false) {
  loading.value = true
  if (!silent) pageError.value = ''
  try {
    summary.value = await fetchJson('/api/onboarding/summary')
    syncAiFormFromSummary(forceAiSync)
    applyRuntimeSummary()
    syncActiveDeviceSelection()
    await loadBasePlays()
    syncAutoPilotStreamState()
    if (!silent) setNotice('状态已更新。', 'success')
  } catch (e: any) {
    pageError.value = e?.message || '加载失败'
  } finally {
    loading.value = false
  }
}

// 设备精灵 · 后端 chat.js 已注入当前真机 + 6 个本地玩法 + CUNZHI01 能力，
// 这里只负责发消息、清空、滚动 + 芯片触发。
async function chatLoadHistory() {
  try {
    const res = await fetch(`/api/chat/history?sessionId=${encodeURIComponent(CHAT_SESSION_ID)}`)
    if (!res.ok) return
    const data = await res.json()
    if (Array.isArray(data?.history)) {
      chatMessages.value = data.history.map(normalizeChatMessage)
      chatScrollBottom()
    }
  } catch (_) { /* best-effort */ }
}

function chatScrollBottom() {
  nextTick(() => {
    const el = chatThreadRef.value
    if (!el) return
    const overflowY = window.getComputedStyle(el).overflowY
    const canScrollInside = overflowY === 'auto' || overflowY === 'scroll'
    if (canScrollInside && el.scrollHeight > el.clientHeight + 4) {
      el.scrollTop = el.scrollHeight
      return
    }
    el.scrollIntoView({ block: 'end', behavior: 'smooth' })
  })
}

async function chatSend() {
  const text = chatDraft.value.trim()
  if (!text || chatSending.value) return
  if (!aiConfigReady.value) {
    ElMessage.warning('请先在「剧情模型」保存 API Key 后再发起对话')
    return
  }
  chatMessages.value.push({ role: 'user', content: text })
  chatDraft.value = ''
  chatSending.value = true
  chatScrollBottom()
  try {
    const res = await fetch('/api/chat/send', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ message: text, sessionId: CHAT_SESSION_ID, deviceId: activeDevice.value?.id || '' }),
    })
    const data = await res.json()
    if (!res.ok) throw new Error(data?.error?.message || data?.message || `HTTP ${res.status}`)
    chatMessages.value.push({ role: 'assistant', content: data.reply || '(无回复)' })
    if (Array.isArray(data?.commands) && data.commands.length > 0) {
      reflectOutputCommandDelivery(data.commands)
      await loadDeviceCommands()
    }
  } catch (e: any) {
    chatMessages.value.push({ role: 'assistant', content: `没成：${e?.message || e}` })
  } finally {
    chatSending.value = false
    chatScrollBottom()
  }
}

async function loadSensorSnapshot() {
  try {
    const r: any = await fetchJson('/api/sensors/snapshot')
    const devs = Array.isArray(r?.devices) ? r.devices : []
    if (devs.length === 0) { sensorSnapshot.value = null; return }
    // 优先取当前控制设备，再退到推荐设备，最后才取最近有更新的那台，避免多设备时串感应数据。
    const me = pickSnapshotDevice(devs)
    if (!me) { sensorSnapshot.value = null; return }
    sensorSnapshot.value = { sphincterPressure: Number(me.sphincterPressure) || 0, tiptoePressure: Number(me.tiptoePressure) || 0, lastUpdateAt: Number(me.lastUpdateAt) || 0 }
  } catch (_) { /* best-effort */ }
}

async function applySelectedSensorPreset() {
  const preset = selectedSensorPreset.value
  if (!preset) return
  await simulateSensor(preset.kind, preset.value)
}

async function simulateSensor(kind: 'sphincterPressure' | 'tiptoePressure' | 'both', value: number) {
  if (!activeDevice.value?.connected) { ElMessage.warning('当前控制的真机未在线'); return }
  if (sensorBusy.value) return
  sensorBusy.value = kind === 'both' ? 'dual' : (kind === 'sphincterPressure' ? (value > 50 ? 'sp-up' : 'sp-relax') : (value > 50 ? 'tt-up' : 'tt-down'))
  try {
    if (kind === 'both') {
      await apiPost('/api/sensors/event', { deviceId: activeDevice.value.id, kind: 'sphincterPressure', value, source: 'simulator' })
      await apiPost('/api/sensors/event', { deviceId: activeDevice.value.id, kind: 'tiptoePressure', value, source: 'simulator' })
    } else {
      await apiPost('/api/sensors/event', { deviceId: activeDevice.value.id, kind, value, source: 'simulator' })
    }
    await loadSensorSnapshot()
    // 自动闭环让位给本地玩法时，不再提示“自动推进”，避免用户以为 AI NPC 失灵。
    if (autoPilotYieldingToPlay.value) {
      ElMessage.info('感应联动已触发，本地玩法下一拍会读取；自动闭环正在让位。')
    } else if (!autoPilotEnabled.value) {
      chatDraft.value = '（体感信号刚变了）'
      void chatSend()
    } else {
      ElMessage.info('感应联动已触发，小念会按体感信号推进剧情')
    }
  } catch (e: any) {
    ElMessage.error(e?.message || 'sensor 注入失败')
  } finally {
    sensorBusy.value = ''
  }
}

async function resetSensor() {
  if (sensorBusy.value) return
  sensorBusy.value = 'reset'
  try {
    await apiPost('/api/sensors/reset', activeDevice.value?.id ? { deviceId: activeDevice.value.id } : {})
    resetSensorPanel()
    ElMessage.success(activeDevice.value?.id ? '当前真机的体感信号已归零' : '体感信号已归零')
  } catch (e: any) {
    ElMessage.error(e?.message || '清空失败')
  } finally {
    sensorBusy.value = ''
  }
}

async function loadBasePlays() {
  try {
    const res: any = await fetchJson('/api/device-spirit/plays')
    const all = Array.isArray(res?.plays) ? res.plays : []
    basePlays.value = all.filter((p: any) => p && p.id && !String(p.id).startsWith('custom-'))
    if (!basePlays.value.some((play) => play.id === selectedPlayId.value)) {
      selectedPlayId.value = basePlays.value[0]?.id || ''
    }
  } catch (e) {
    // 拉不到就保留空数组，不阻断主流程
  }
}

// 玩法 chip 点击：开一个多阶段玩法会话（按本地游戏规则），小念一轮推一段，强度由 sensor 动态定。
// 不再「一发脉冲 + 一长段就结束」：真机强度交给小念按阶段 + sensor 调 set_output，分多轮推进。
async function triggerPlay(play: any) {
  if (!play || !play.id) return
  if (!aiConfigReady.value) {
    ElMessage.warning('请先在「剧情模型」保存 API Key')
    return
  }
  if (!activeDevice.value?.connected) {
    ElMessage.warning('真机未在线，无法触发玩法')
    return
  }
  if (busy.value) return
  busy.value = 'play-' + play.id
  playBusyId.value = play.id
  playCfgError.value = ''
  try {
    const r: any = await apiPost('/api/chat/start-play', { playId: play.id, sessionId: CHAT_SESSION_ID, deviceId: activeDevice.value?.id || '' })
    if (!r?.ok) throw new Error('玩法会话启动失败')
    openPlayStream()
    // 玩法启动即把全局真机 HUD 弹出，方便实时盯着体感与强度。
    try { window.dispatchEvent(new CustomEvent('cp:play-started', { detail: { playId: play.id, title: play.title } })) } catch {}
    void fetchPlayConfig()
    const title = r.play?.title || play.title
    const phase = r.phase?.name || '开场'
    const total = r.totalPhases || 4
    const nudge = r.nudge
    const nudgeLine = (nudge && nudge.ok)
      ? `开场已轻推（${phase}档）·链路 ${String(nudge.transport || '').toLowerCase() || 'unknown'}。`
      : (nudge && nudge.error ? `开场轻推失败：${nudge.error.message || nudge.error.code || '未知'}。` : '')
    chatMessages.value.push({
      role: 'system',
      content: `🎮 启动玩法「${title}」（${total} 阶段·按本地游戏规则）· 当前：${phase}。${nudgeLine} 小念一轮推一段，强度会跟随体感信号；回她一句就进下一段。`,
    })
    const cap = String(r.play?.capability || 'strength')
    const range = Array.isArray(r.play?.intensityRange) ? r.play.intensityRange : [20, 60]
    const minV = Math.max(1, Number(range[0]) || 20)
    const maxV = Math.max(minV, Number(range[1]) || minV)
    const openingV = Math.max(minV, Math.min(maxV, Number(nudge?.value) || Math.round((minV + maxV) / 2)))
    const sysReminder = [
      `[剧情信号] 玩家触发了玩法「${title}」，当前阶段是「${phase}」/${total}。`,
      `本地玩法引擎已接管真机；你调用 set_output 时只表达这一拍剧情意图，最终由引擎按体感信号、安全上限和停止线落到真机。`,
      `capability=${cap}，建议先从 value=${openingV} 起手，并在 ${minV}-${maxV} 之间按阶段、语气和体感信号微调；durationMs 400-900 即可。`,
      '你必须先调用一次 set_output，再用 2-4 句推进当前阶段，结尾留钩子等玩家回应；不要向用户复述工具名，也不要把后续阶段一次说完。',
    ].join(' ')
    const res2: any = await fetchJson('/api/chat/send', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        message: '[系统] 玩法「' + title + '」开始，从「' + phase + '」阶段演起',
        sessionId: CHAT_SESSION_ID,
        systemReminder: sysReminder,
        deviceId: activeDevice.value?.id || '',
      }),
    })
    if (res2?.reply) {
      chatMessages.value.push({ role: 'assistant', content: res2.reply })
    }
    if (Array.isArray(res2?.commands) && res2.commands.length > 0) {
      reflectOutputCommandDelivery(res2.commands, '玩法开场')
      await loadDeviceCommands()
    }
    chatScrollBottom()
  } catch (e: any) {
    chatMessages.value.push({ role: 'assistant', content: '没成：' + (e?.message || String(e)) })
    chatScrollBottom()
  } finally {
    busy.value = ''
    playBusyId.value = ''
  }
}

async function triggerSelectedPlay() {
  if (!selectedPlay.value) {
    ElMessage.warning('还没有可启动的本地玩法')
    return
  }
  await triggerPlay(selectedPlay.value)
}

// 备用叙事只描述体感和阶段，不写具体器械外形或不存在的设备声音，避免和真实设备不匹配。
const FALLBACK_NARRATIVE = {
  'pressure-edging': [
    '我把这一拍压低一点，让你先稳住呼吸。',
    '刚刚已经靠近停止线了，下一拍我会按体感信号决定收紧还是松开。',
    '别急，真机现在跟着本地引擎走，不靠嘴上空说。',
  ],
  'pressure-edging-v2': [
    '这一轮节奏更快，我只写当前这一拍。',
    '体感贴近边缘时会立刻空拍，回落后再重新推上来。',
    '你只要回我一句，下一拍就继续。',
  ],
  'pressure-lock': [
    '保持住。',
    '我会让强度按当前阶段一点点压上去，体感过线就停。',
    '别和引擎抢节奏，真机已经在照规则执行。',
  ],
  'pressure-pulse': [
    '这一拍先短促推进，再等体感回落。',
    '如果体感靠近停止线，我会立刻让它空一下。',
    '下一拍看你能不能稳住。',
  ],
  'pressure-edge-3stage': [
    '第一段先稳住，第二段再收紧，第三段只贴边不越线。',
    '每一拍都按真实体感判定，不一次写完整段。',
    '你回我一句，我们继续下一段。',
  ],
  default: [
    '这一拍已经落到真机。',
    '我会按当前玩法阶段和安全上限推进，不乱加不存在的规则。',
    '继续的话，回我一句就进入下一拍。',
  ],
}
function pickFallbackLines(play) {
  return (FALLBACK_NARRATIVE[play?.id] || FALLBACK_NARRATIVE.default)
}
async function ensureNarrativeFallback(play, playResult, llmRes) {
  try {
    const lines = pickFallbackLines(play)
    const baseV = Number(playResult?.value) || 30
    const baseD = Number(playResult?.durationMs) || 600
    const fallbackV = Math.min(255, Math.max(1, baseV + 10))
    const fallbackD = Math.min(5000, Math.max(200, baseD - 100))
    chatMessages.value.push({ role: 'system', content: '🎬 小念（备用叙事）' })
    chatMessages.value.push({ role: 'assistant', content: lines.join('\n') })
    const fb2 = await apiPost('/api/device-spirit/test-pulse', {
      deviceId: playResult?.deviceId,
      value: fallbackV,
      durationMs: fallbackD,
      source: 'manual',
    }).catch(() => null)
    if (fb2 && fb2.ok) {
      chatMessages.value.push({ role: 'system', content: '⚡ 落地：真机以 ' + fallbackV + '/255 推 ' + fallbackD + 'ms（链路 ' + fb2.transport + '）' })
    } else if (fb2 && fb2.error) {
      chatMessages.value.push({ role: 'system', content: '⚠️ 真机落地失败：' + (fb2.error.message || fb2.error.code || '未知') })
    }
  } catch (e) {
    console.warn('ensureNarrativeFallback failed', e?.message || e)
  }
}

// === 备用叙事段 ===
// 仅在需要前端兜底补一句时使用；真机控制仍以后端引擎/AI 工具调用为准。

async function chatClear() {
  try {
    await fetch(`/api/chat/history?sessionId=${encodeURIComponent(CHAT_SESSION_ID)}`, { method: 'DELETE' })
  } catch (_) { /* best-effort */ }
  chatMessages.value = []
}

// 芯片触发：试运行 / 立刻停直接调底层，其他填入输入框后由模型回答。
function quickChip(prompt: string) {
  if (!aiConfigReady.value) {
    ElMessage.warning('请先在「剧情模型」保存 API Key 后再发起对话')
    return
  }
  if (prompt === '帮我发一次试运行') { void testPulse(); return }
  if (prompt === '立刻停') { void stopAll(); return }
  chatDraft.value = prompt
  void chatSend()
}

function liquidGlassConfig(options: Record<string, number>) {
  // Liquid Glass: a single dominant light from above, a calm centre,
  // and only the slightest refraction. Too much specular / chroma makes the
  // panel read as plastic, not glass — keep the values quiet.
  return JSON.stringify({
    blurAmount: 0.04,
    refraction: 0.62,
    chromAberration: 0.022,
    edgeHighlight: 0.16,
    specular: 0.58,
    fresnel: 0.78,
    distortion: 0.0018,
    cornerRadius: 22,
    zRadius: 22,
    opacity: 0.94,
    saturation: 0.06,
    tintStrength: 0.04,
    brightness: 0.04,
    shadowOpacity: 0.22,
    shadowSpread: 22,
    shadowOffsetY: 10,
    ...options,
  })
}

// CSS-side pointer glow — eased so the highlight glides instead of snapping.
// The WebGL LiquidGlass material already follows the pointer for refraction;
// this only drives the soft `::before` halo on top of the hero, so the two
// systems reinforce each other instead of fighting.
function handleHeroPointerMove(event: PointerEvent) {
  const hero = heroRef.value
  if (!hero) return
  const rect = hero.getBoundingClientRect()
  pendingHeroPointer = {
    x: ((event.clientX - rect.left) / rect.width) * 100,
    y: ((event.clientY - rect.top) / rect.height) * 100,
  }
  if (heroPointerFrame !== null) return
  heroPointerFrame = window.requestAnimationFrame(() => {
    heroPointerFrame = null
    if (!pendingHeroPointer || !heroRef.value) return
    const heroEl = heroRef.value
    const currentX = parseFloat(heroEl.style.getPropertyValue('--glass-light-x')) || 50
    const currentY = parseFloat(heroEl.style.getPropertyValue('--glass-light-y')) || 30
    const nextX = currentX + (pendingHeroPointer.x - currentX) * 0.35
    const nextY = currentY + (pendingHeroPointer.y - currentY) * 0.35
    heroEl.style.setProperty('--glass-light-x', `${nextX.toFixed(1)}%`)
    heroEl.style.setProperty('--glass-light-y', `${nextY.toFixed(1)}%`)
    heroEl.style.setProperty('--glass-light-opacity', '.95')
  })
}

function resetHeroPointer() {
  pendingHeroPointer = null
  if (heroPointerFrame !== null) {
    window.cancelAnimationFrame(heroPointerFrame)
    heroPointerFrame = null
  }
  heroRef.value?.style.setProperty('--glass-light-opacity', '.28')
}

function handleCockpitPointerMove(event: PointerEvent) {
  const target = event.currentTarget
  if (!(target instanceof HTMLElement)) return
  const rect = target.getBoundingClientRect()
  const x = ((event.clientX - rect.left) / Math.max(rect.width, 1)) * 100
  const y = ((event.clientY - rect.top) / Math.max(rect.height, 1)) * 100
  target.style.setProperty('--cockpit-light-x', `${x.toFixed(1)}%`)
  target.style.setProperty('--cockpit-light-y', `${y.toFixed(1)}%`)
  target.style.setProperty('--cockpit-light-opacity', '.96')
}

function resetCockpitPointer(event: PointerEvent) {
  const target = event.currentTarget
  if (!(target instanceof HTMLElement)) return
  target.style.setProperty('--cockpit-light-opacity', '.56')
}

function cockpitGlassConfig(darkTheme: boolean, panel = false) {
  return liquidGlassConfig(darkTheme
    ? {
        blurAmount: panel ? 0.16 : 0.20,
        refraction: panel ? 0.86 : 0.98,
        chromAberration: panel ? 0.038 : 0.052,
        edgeHighlight: panel ? 0.30 : 0.38,
        specular: panel ? 0.78 : 0.92,
        fresnel: 0.94,
        distortion: panel ? 0.0024 : 0.0034,
        cornerRadius: panel ? 20 : 22,
        zRadius: panel ? 26 : 34,
        opacity: 0.9,
        saturation: 0.16,
        tintStrength: 0.08,
        brightness: 0.08,
        shadowOpacity: panel ? 0.34 : 0.42,
        shadowSpread: panel ? 22 : 28,
        shadowOffsetY: panel ? 12 : 16,
        bevelMode: 0,
      }
    : {
        blurAmount: panel ? 0.14 : 0.18,
        refraction: panel ? 0.78 : 0.92,
        chromAberration: panel ? 0.032 : 0.046,
        edgeHighlight: panel ? 0.24 : 0.34,
        specular: panel ? 0.68 : 0.84,
        fresnel: 0.9,
        distortion: panel ? 0.002 : 0.003,
        cornerRadius: panel ? 20 : 22,
        zRadius: panel ? 24 : 32,
        opacity: 0.88,
        saturation: 0.1,
        tintStrength: 0.05,
        brightness: 0.06,
        shadowOpacity: panel ? 0.24 : 0.32,
        shadowSpread: panel ? 20 : 26,
        shadowOffsetY: panel ? 10 : 14,
        bevelMode: 0,
      })
}

async function initializeLiquidGlass() {
  const request = ++liquidGlassRequest
  liquidGlassInstances.forEach((instance) => instance.destroy())
  liquidGlassInstances = []
  liquidGlassActive.value = false
  cockpitGlassActive.value = false
  await nextTick()

  const page = setupPageRef.value
  if (!page || !window.WebGLRenderingContext) return

  const darkTheme = effectiveTheme.value === 'dark'
  try {
    const instances: Array<{ destroy: () => void }> = []
    const cockpitElements = [flowDashboardRef.value, flowPanelRef.value].filter(Boolean) as HTMLElement[]
    const glassRoot = heroGlassRootRef.value
    const hero = heroRef.value
    cockpitGlassActive.value = cockpitElements.length > 0
    liquidGlassActive.value = cockpitElements.length > 0 || !!(glassRoot && hero)
    if (cockpitElements.length) {
      cockpitElements.forEach((element) => {
        element.dataset.config = cockpitGlassConfig(darkTheme, element === flowPanelRef.value)
      })
      const cockpitGlass = await LiquidGlass.init({
        root: page,
        glassElements: cockpitElements,
        defaults: {
          cornerRadius: 22,
          zRadius: 32,
          refraction: darkTheme ? 0.98 : 0.92,
          chromAberration: darkTheme ? 0.052 : 0.046,
          specular: darkTheme ? 0.92 : 0.84,
          fresnel: 0.92,
          distortion: 0.003,
        },
      })
      instances.push(cockpitGlass)
    }

    if (glassRoot && hero) {
      hero.dataset.config = liquidGlassConfig(darkTheme
        ? {
            // Dark: a touch more refraction so the panel feels like it sits above a
            // deep plate, but the edge stays calm — no rainbow ring.
            blurAmount: 0.04,
            refraction: 0.68,
            chromAberration: 0.026,
            edgeHighlight: 0.20,
            specular: 0.66,
            fresnel: 0.82,
            saturation: 0.12,
            brightness: 0.08,
            shadowOpacity: 0.32,
          }
        : {
            // Light: even calmer — the panel should look like it floats on white.
            blurAmount: 0.05,
            refraction: 0.55,
            edgeHighlight: 0.14,
            specular: 0.52,
            saturation: 0.04,
            brightness: 0.02,
          })
      const heroGlass = await LiquidGlass.init({ root: glassRoot, glassElements: [hero] })
      instances.push(heroGlass)
    }

    if (request !== liquidGlassRequest) {
      instances.forEach((instance) => instance.destroy())
      return
    }
    liquidGlassInstances = instances
    liquidGlassActive.value = instances.length > 0
    cockpitGlassActive.value = cockpitElements.length > 0
  } catch (error) {
    liquidGlassInstances.forEach((instance) => instance.destroy())
    liquidGlassInstances = []
    liquidGlassActive.value = false
    cockpitGlassActive.value = false
    console.warn('Liquid glass enhancement is unavailable; using the CSS material fallback.', error)
  }
}

async function run(key: string, fn: () => Promise<any>, okMsg: string | ((result: any) => string), opts: { skipRefresh?: boolean } = {}) {
  busy.value = key
  notice.value = { text: '', type: 'info' }
  pageError.value = ''
  try {
    const result = await fn()
    const message = typeof okMsg === 'function' ? okMsg(result) : okMsg
    setNotice(message, 'success')
    ElMessage.success(message)
    if (!opts.skipRefresh) await refreshAll(true)
    if (key === 'test-pulse' || key === 'stop') await loadDeviceCommands()
  } catch (e: any) {
    setNotice(e?.message || '失败', 'error')
    ElMessage.error(e?.message || '失败')
  } finally {
    busy.value = ''
  }
}

const applyBridge = (enabled: boolean) => run(
  enabled ? 'apply-bridge-enabled' : 'apply-bridge-disabled',
  () => apiPost('/api/onboarding/bridge/apply', { deviceId: activeDevice.value?.id || '', enabled }),
  enabled ? '桥接设置已写入并启用。' : '桥接设置已写入。',
)
function formatDispatchTransport(result: any) {
  const transport = String(result?.transport || result?.result?.transport || '').toLowerCase()
  if (transport === 'mqtt') return 'MQTT'
  if (transport === 'ble') return 'BLE'
  return transport ? transport.toUpperCase() : '未确认链路'
}

const testPulse = () => run(
  'test-pulse',
  () => apiPost('/api/device-spirit/test-pulse', { deviceId: activeDevice.value?.id || '' }),
  (result) => `试运行已发出，链路：${formatDispatchTransport(result)}。`,
)
const stopAll = () => run(
  'stop',
  () => apiPost('/api/device-spirit/stop', { deviceId: activeDevice.value?.id || '' }),
  (result) => result?.transport === 'noop' ? '当前无真机在线，暂停已记为 noop。' : `停止指令已发出，链路：${formatDispatchTransport(result)}。`,
)

async function openSillyTavern() {
  busy.value = 'open-st'
  try {
    const res: any = await apiPost('/api/install/sillytavern/open', {})
    if (res?.reachable) {
      setNotice(`酒馆已打开：${res.url}`, 'success')
      ElMessage.success(`酒馆已打开：${res.url}`)
    } else {
      const hint = res?.notice || (res?.installDir
        ? `未检测到酒馆运行；已为您打开安装目录 ${res.installDir}，请双击 Start 脚本后再点「打开酒馆」。`
        : '未检测到酒馆运行，请先安装并启动 SillyTavern。')
      setNotice(hint, 'warning')
      ElMessage.warning(hint)
    }
  } catch (e: any) {
    ElMessage.error(e?.message || '打开酒馆失败')
  } finally {
    busy.value = ''
  }
}

async function saveAiConfig() {
  busy.value = 'save-ai'
  notice.value = { text: '', type: 'info' }
  pageError.value = ''
  try {
    await apiPost('/api/onboarding/ai-config/save', {
      provider: aiForm.provider,
      model: aiForm.model,
      apiKey: aiForm.apiKey,
      baseUrl: aiForm.baseUrl,
    })
    setNotice('剧情模型配置已同步到酒馆。', 'success')
    ElMessage.success('剧情模型配置已同步到酒馆。')
    aiForm.apiKey = ''
    aiFormDirty.value = false
    await refreshAll(true, true)
    aiConfigExpanded.value = false
  } catch (e: any) {
    setNotice(e?.message || '保存失败', 'error')
    ElMessage.error(e?.message || '保存失败')
  } finally {
    busy.value = ''
  }
}


function normalizeTheme(value: string): ThemeMode | '' {
  const normalized = value.trim().toLowerCase()
  if (['dark', 'dark-mode', 'theme-dark', 'dark-theme'].includes(normalized)) return 'dark'
  if (['light', 'light-mode', 'theme-light', 'light-theme'].includes(normalized)) return 'light'
  return ''
}

function detectEffectiveTheme(): ThemeMode {
  if (themePreference.value === 'light' || themePreference.value === 'dark') return themePreference.value
  const roots = [document.documentElement, document.body].filter(Boolean)
  for (const node of roots) {
    for (const attribute of EXTERNAL_THEME_ATTRIBUTES) {
      const theme = normalizeTheme(node.getAttribute(attribute) || '')
      if (theme) return theme
    }
    for (const className of node.classList) {
      const theme = normalizeTheme(className)
      if (theme) return theme
    }
  }

  for (const node of roots) {
    const theme = normalizeTheme(window.getComputedStyle(node).colorScheme || '')
    if (theme) return theme
  }
  return systemThemeMedia.matches ? 'dark' : 'light'
}

function toggleThemeMode() {
  themePreference.value = effectiveTheme.value === 'dark' ? 'light' : 'dark'
  try { localStorage.setItem(THEME_PREF_KEY, themePreference.value) } catch (_) {}
  syncExternalTheme()
}

function scheduleLiquidGlassRebuild() {
  if (!setupPageRef.value) return
  if (liquidGlassRebuildTimer) window.clearTimeout(liquidGlassRebuildTimer)
  liquidGlassRebuildTimer = window.setTimeout(() => {
    liquidGlassRebuildTimer = null
    void initializeLiquidGlass()
  }, 100)
}

function syncExternalTheme(rebuildGlass = true) {
  const page = setupPageRef.value
  if (!page) return
  const nextTheme = detectEffectiveTheme()
  if (nextTheme === effectiveTheme.value) return
  effectiveTheme.value = nextTheme
  if (rebuildGlass) scheduleLiquidGlassRebuild()
}

function handleSystemThemeChange() {
  syncExternalTheme()
}

// ---------- 实时传感器可视化 + AI 自动闭环 ----------
// liveDisplay = 实时跳动的客观体感（真机 report 或仿真注入都会更新）；spark 用历史点画。
const liveDisplay = reactive<{ sp: number | null; tt: number | null }>({ sp: null, tt: null })
const liveSource = ref<'device' | 'simulator' | ''>('')
const liveUpdateAt = ref(0)
const sensorReportDelayMs = ref<number | null>(null)
const spHistory = ref<number[]>([])
const maxScaleSp = ref(100)
const maxScaleTt = ref(100)
const sensorScaleOpen = ref(false)
const SENSOR_SCALE_PRESETS = [
  { label: '敏感', value: 80 },
  { label: '标准', value: 100 },
  { label: '耐受', value: 140 },
  { label: '深压', value: 200 },
]
let _scaleDebounce: any = null
function scheduleSensorScale() { if (_scaleDebounce) clearTimeout(_scaleDebounce); _scaleDebounce = setTimeout(() => { void saveSensorScale() }, 180) }
async function saveSensorScale() {
  if (!activeDevice.value?.id) return
  try { await apiPost('/api/sensors/scale', { deviceId: activeDevice.value.id, sphincterPressure: maxScaleSp.value, tiptoePressure: maxScaleTt.value }) } catch (_) { /* best-effort */ }
}
function applySensorScalePreset(channel: 'sp' | 'tt', value: number) {
  const next = Number(value) || 100
  if (channel === 'sp') maxScaleSp.value = next
  else maxScaleTt.value = next
  scheduleSensorScale()
}
function isSensorScalePresetActive(current: number, target: number) {
  return Math.abs((Number(current) || 0) - (Number(target) || 0)) < 0.05
}
async function loadSensorScale() {
  if (!activeDevice.value?.id) return
  try { const r: any = await fetchJson('/api/sensors/scale?deviceId=' + encodeURIComponent(activeDevice.value.id)); if (r && r.ok) { maxScaleSp.value = Number(r.sphincterPressure) || 100; maxScaleTt.value = Number(r.tiptoePressure) || 100 } } catch (_) { /* best-effort */ }
}
const ttHistory = ref<number[]>([])
const liveClock = ref(Date.now())
let liveClockTimer: number | null = null
let sensorEventSource: EventSource | null = null
let sensorStreamDeviceId = ''
const autoPilotEnabled = ref(false)
const autoPilotBusy = ref(false)
const autoPilotFireCount = ref(0)
const autoPilotDeviceId = ref('')
let autoPilotEventSource: EventSource | null = null
const autoPilotDevice = computed(() => {
  const targetId = String(autoPilotDeviceId.value || '').trim()
  if (!targetId) return null
  return devices.value.find((dev: any) => String(dev?.id || '').trim() === targetId) || null
})
const autoPilotDeviceName = computed(() => {
  const targetId = String(autoPilotDeviceId.value || '').trim()
  if (autoPilotDevice.value) return String(autoPilotDevice.value?.name || autoPilotDevice.value?.nickname || targetId)
  if (targetId) return targetId
  return autoPilotEnabled.value ? '目标待绑定' : '当前真机'
})
const autoPilotYieldingToPlay = computed(() => !!runtimeAutoPilotStatus.value.yieldingToPlay)
const autoPilotBindingTone = computed<ControlChipState>(() => {
  if (autoPilotBusy.value) return 'info'
  if (autoPilotYieldingToPlay.value) return 'warn'
  if (autoPilotEnabled.value && !String(autoPilotDeviceId.value || '').trim()) return 'warn'
  if (autoPilotEnabled.value && autoPilotDevice.value?.connected) return 'on'
  if (autoPilotEnabled.value) return 'off'
  return 'info'
})
const autoPilotBindingText = computed(() => {
  if (autoPilotBusy.value && !autoPilotEnabled.value) return '自动闭环切换中'
  if (autoPilotYieldingToPlay.value) return '自动闭环 · 已让位'
  if (autoPilotEnabled.value && !String(autoPilotDeviceId.value || '').trim()) return '自动闭环 · 目标待绑定'
  if (autoPilotEnabled.value) return `自动闭环 · ${autoPilotDeviceName.value}`
  if (autoPilotDeviceId.value) return `上次闭环 · ${autoPilotDeviceName.value}`
  return '自动闭环待机'
})
const autoPilotStatusHint = computed(() => {
  if (autoPilotYieldingToPlay.value) {
    const playTitle = runtimeAutoPilotStatus.value.yieldPlayTitle || runtimePlayStatus.value.title || '本地玩法'
    return `${playTitle} 正在按本地引擎控制真机；自动闭环暂时让位，停止玩法后会继续等待体感信号。`
  }
  if (autoPilotEnabled.value) {
    if (!String(autoPilotDeviceId.value || '').trim()) return '自动闭环已开启，但后端状态缺少 deviceId；新后端会在读取状态或下一次触发前自动补绑第一台在线真机。'
    const triggerSummary = autoPilotFireCount.value > 0 ? `已触发 ${autoPilotFireCount.value} 次` : '等待下一次有效体感信号'
    return `${autoPilotDeviceName.value} · ${triggerSummary}`
  }
  if (autoPilotDeviceId.value) return `上次绑定 ${autoPilotDeviceName.value}`
  return '开启后会锁定当前控制设备'
})
const autoPilotButtonType = computed(() => {
  if (autoPilotYieldingToPlay.value) return 'warning'
  return autoPilotEnabled.value ? 'success' : 'default'
})
const autoPilotButtonText = computed(() => {
  if (autoPilotYieldingToPlay.value) return '让位中'
  return autoPilotEnabled.value ? '闭环开' : '闭环'
})
const autoPilotButtonTitle = computed(() => {
  if (autoPilotYieldingToPlay.value) return autoPilotStatusHint.value
  return autoPilotEnabled.value
    ? '小念正按体感信号自动推进剧情 + 控制真机，再点关闭'
    : '开启后：体感变化由小念自动读取并推进剧情、控制真机'
})

function toneOf(v: number | null, max: number = 100): 'ok' | 'warn' | 'danger' | 'idle' {
  if (v === null || v === undefined || Number.isNaN(v as number)) return 'idle'
  const m = Math.max(1, Number(max) || 100)
  if (v >= m * 0.55) return 'danger'
  if (v >= m * 0.3) return 'warn'
  return 'ok'
}
function formatSensorValue(v: number | null): string {
  if (v === null || v === undefined || Number.isNaN(v as number)) return '--'
  const n = Number(v)
  return Number.isInteger(n) ? String(n) : n.toFixed(1)
}
const SENSOR_PERCENT_DIGITS = 5
const EDGING_PLAY_IDS = new Set(['pressure-edging', 'pressure-edging-v2', 'pressure-edge-3stage', 'pressure-pulse', 'pressure-lock'])
function normalizedValue(v: number | null, max: number = 100): number | null {
  if (v === null || v === undefined || Number.isNaN(v as number)) return null
  const m = Math.max(1, Number(max) || 100)
  return Math.max(0, Math.min(100, Number((((Number(v) / m) * 100)).toFixed(SENSOR_PERCENT_DIGITS))))
}
function rawValueForPercent(percent: number | null, max: number = 100): number | null {
  if (percent === null || percent === undefined || Number.isNaN(percent as number)) return null
  const m = Math.max(1, Number(max) || 100)
  return Number((((Math.max(0, Number(percent) || 0) / 100) * m)).toFixed(1))
}
function optionalNumber(value: any): number | null {
  if (value === null || value === undefined || value === '') return null
  const num = Number(value)
  return Number.isFinite(num) ? num : null
}
function normalizedPreview(v: number | null, max: number = 100): string {
  const pct = normalizedValue(v, max)
  return pct === null ? '--' : pct.toFixed(SENSOR_PERCENT_DIGITS)
}
function sensorPercentLabel(v: number | null, max: number = 100): string {
  const pct = normalizedValue(v, max)
  return pct === null ? '--' : `${pct.toFixed(SENSOR_PERCENT_DIGITS)}%`
}
function sensorPercentCompactLabel(v: number | null, max: number = 100): string {
  const pct = normalizedValue(v, max)
  return pct === null ? '--' : `${pct.toFixed(1)}%`
}
function sensorPctNumber(v: number | null, max: number = 100): number {
  const pct = normalizedValue(v, max)
  return pct === null ? 0 : pct
}
function sensorBatteryMeter(id: 'sp' | 'tt', label: string, value: number | null, max: number) {
  const pct = sensorPctNumber(value, max)
  return {
    id,
    label,
    pct,
    fill: `${pct.toFixed(2)}%`,
    percent: sensorPercentCompactLabel(value, max),
    raw: formatSensorValue(value),
    max: formatSensorValue(max),
    tone: toneOf(value, max),
  }
}
const sensorBatteryMeters = computed(() => [
  sensorBatteryMeter('sp', '气压', liveDisplay.sp, maxScaleSp.value),
  sensorBatteryMeter('tt', '踮脚', liveDisplay.tt, maxScaleTt.value),
])
function sensorOverflow(v: number | null, max: number = 100): boolean {
  if (v === null || v === undefined || Number.isNaN(v as number)) return false
  return Number(v) > Math.max(1, Number(max) || 100)
}
function scalePresetPct(scale: number): number {
  const safe = Math.max(20, Math.min(500, Number(scale) || 100))
  return Number((((safe - 20) / 480) * 100).toFixed(2))
}
function sensorScaleHint(v: number | null, max: number = 100): string {
  const pct = normalizedValue(v, max)
  if (pct === null) return '等待新体感后再判断；玩法会先折算成百分比，再和停止线比较。'
  if (sensorOverflow(v, max)) return `当前原始值已超过 100% 线，玩法会按 ${Number(100).toFixed(SENSOR_PERCENT_DIGITS)}% 处理；如果这是静息本底，请把 100% 线调高。`
  return `当前折算为 ${pct.toFixed(SENSOR_PERCENT_DIGITS)}%，离 100% 线还差 ${(100 - pct).toFixed(SENSOR_PERCENT_DIGITS)}%。停止线另由本底 + 寸止阈值决定。`
}
function rangeVisualStyle(value: number, min: number, max: number, accent: string, accentStrong: string): CSSProperties {
  const lo = Number(min) || 0
  const hi = Number(max) || 1
  const span = Math.max(1e-6, hi - lo)
  const safe = Math.max(lo, Math.min(hi, Number(value) || lo))
  const fill = ((safe - lo) / span) * 100
  return {
    '--range-fill': `${fill.toFixed(2)}%`,
    '--range-accent': accent,
    '--range-accent-strong': accentStrong,
  } as CSSProperties
}
function sparkPoints(arr: number[], max: number = 100): string {
  const a = arr && arr.length ? arr.slice(-40) : [0]
  const step = 100 / Math.max(1, a.length - 1)
  const safeMax = Math.max(1, Number(max) || 100)
  return a.map((v, i) => `${(i * step).toFixed(2)},${(24 - (Math.min(100, (Math.max(0, Number(v) || 0) / safeMax) * 100) / 100) * 24).toFixed(2)}`).join(' ')
}
const sensorSourceLabel = computed(() => liveSource.value === 'device' ? '真机回传' : liveSource.value === 'simulator' ? '仿真注入' : '待机')
const sensorExpectedFreshMs = computed(() => Math.max(1500, Math.min(30_000, (Number(sensorReportDelayMs.value) || 1000) * 6)))
const sensorAlive = computed(() => liveUpdateAt.value > 0 && liveClock.value - liveUpdateAt.value < sensorExpectedFreshMs.value)
const sensorLiveAgeMs = computed(() => (liveUpdateAt.value ? Math.max(0, liveClock.value - liveUpdateAt.value) : 0))
const sensorLiveAgeLabel = computed(() => {
  if (!liveUpdateAt.value) return '等待感应'
  const ageMs = sensorLiveAgeMs.value
  if (ageMs < 120) return '刚刚'
  if (ageMs < 1000) return `${Math.round(ageMs)}ms 前`
  if (ageMs < 10_000) return `${(ageMs / 1000).toFixed(1)}s 前`
  return `${Math.round(ageMs / 1000)}s 前`
})
const sensorRefreshLabel = computed(() => {
  const target = Number(sensorReportDelayMs.value) || 0
  if (!target) return activeDevice.value?.id ? '感应同步中' : '接入真机后同步'
  if (target <= 250) return '毫秒级感应同步'
  if (target <= 1000) return '实时感应同步'
  return '稳定感应同步'
})
const sensorLiveTone = computed(() => toneOf(liveDisplay.sp, maxScaleSp.value) === 'danger' || toneOf(liveDisplay.tt, maxScaleTt.value) === 'danger' ? 'danger' : sensorAlive.value ? 'ok' : 'idle')
function resetSensorPanel() {
  liveDisplay.sp = null
  liveDisplay.tt = null
  liveSource.value = ''
  liveUpdateAt.value = 0
  spHistory.value = []
  ttHistory.value = []
  sensorSnapshot.value = null
  maxScaleSp.value = 100
  maxScaleTt.value = 100
}

function applySensorValues(sp: number | null, tt: number | null, source: string, at: number) {
  if (typeof sp === 'number') { liveDisplay.sp = sp; if (spHistory.value.length >= 40) spHistory.value.shift(); spHistory.value.push(sp) }
  if (typeof tt === 'number') { liveDisplay.tt = tt; if (ttHistory.value.length >= 40) ttHistory.value.shift(); ttHistory.value.push(tt) }
  if (source === 'device' || source === 'simulator') liveSource.value = source as 'device' | 'simulator'
  liveUpdateAt.value = at || Date.now()
  if (liveDisplay.sp !== null || liveDisplay.tt !== null) {
    sensorSnapshot.value = { sphincterPressure: liveDisplay.sp ?? 0, tiptoePressure: liveDisplay.tt ?? 0, lastUpdateAt: liveUpdateAt.value }
  }
}
function pickSnapshotDevice(devs: any[]) {
  if (!Array.isArray(devs) || devs.length === 0) return null
  const activeId = String(activeDevice.value?.id || '').trim()
  if (activeId) {
    const current = devs.find((d) => d && d.deviceId === activeId)
    if (current) return current
  }
  const fallbackId = String(pickPreferredControlDevice(devices.value)?.id || '').trim()
  if (fallbackId) {
    const preferred = devs.find((d) => d && d.deviceId === fallbackId)
    if (preferred) return preferred
  }
  let freshest = devs[0]
  for (const dev of devs) {
    if (Number(dev?.lastUpdateAt) > Number(freshest?.lastUpdateAt || 0)) freshest = dev
  }
  return freshest || null
}
function applyScaleFromSnapshot(snapshot?: any) { const d = pickSnapshotDevice(snapshot?.devices || []); if (!d) return; if (Number(d.maxSphincterPressure)) maxScaleSp.value = Number(d.maxSphincterPressure); if (Number(d.maxTiptoePressure)) maxScaleTt.value = Number(d.maxTiptoePressure) }
function applyDeviceSnapshot(snapshot?: any) {
  const d = pickSnapshotDevice(snapshot?.devices || [])
  if (!d) return
  applySensorValues(d.sphincterPressure ?? null, d.tiptoePressure ?? null, '', Number(d.lastUpdateAt) || 0)
}
function applyReading(r: any) {
  if (!r || !r.deviceId) return
  if (activeDevice.value && r.deviceId !== activeDevice.value.id) return
  const idx = String(r.kind) === 'tiptoePressure' ? 'tt' : 'sp'
  const cur = { sp: liveDisplay.sp, tt: liveDisplay.tt }
  cur[idx] = Number(r.value)
  applySensorValues(cur.sp, cur.tt, r.source, Number(r.at) || Date.now())
}
function openSensorStream() {
  const deviceId = String(activeDevice.value?.id || '').trim()
  if (sensorEventSource && sensorStreamDeviceId === deviceId) return
  closeSensorStream()
  try {
    sensorStreamDeviceId = deviceId
    const qs = deviceId ? `?deviceId=${encodeURIComponent(deviceId)}` : ''
    sensorEventSource = new EventSource(`/api/sensors/stream${qs}`)
    sensorEventSource.addEventListener('snapshot', (e: MessageEvent) => {
      try {
        const payload = JSON.parse(e.data)
        const reportingDelay = Number(payload?.reporting?.targetDelayMs)
        if (Number.isFinite(reportingDelay) && reportingDelay > 0) sensorReportDelayMs.value = reportingDelay
        const snap = payload?.snapshot
        applyDeviceSnapshot(snap)
        applyScaleFromSnapshot(snap)
      } catch (_) {}
    })
    sensorEventSource.addEventListener('reading', (e: MessageEvent) => { try { applyReading(JSON.parse(e.data)) } catch (_) {} })
    sensorEventSource.addEventListener('reset', (e: MessageEvent) => {
      try {
        const payload = JSON.parse(e.data)
        if (!payload?.deviceId || payload.deviceId === activeDevice.value?.id) resetSensorPanel()
      } catch (_) {
        resetSensorPanel()
      }
    })
    sensorEventSource.addEventListener('scale', (e: MessageEvent) => {
      try {
        const d = JSON.parse(e.data)
        if (d?.deviceId && activeDevice.value?.id && d.deviceId !== activeDevice.value.id) return
        if (d && d.kind === 'sphincterPressure') maxScaleSp.value = Number(d.maxScale) || maxScaleSp.value
        if (d && d.kind === 'tiptoePressure') maxScaleTt.value = Number(d.maxScale) || maxScaleTt.value
      } catch (_) {}
    })
  } catch (_) { /* 浏览器 EventSource 会自动重连 */ }
}
function closeSensorStream() {
  if (sensorEventSource) { try { sensorEventSource.close() } catch (_) {}; sensorEventSource = null }
  sensorStreamDeviceId = ''
  sensorReportDelayMs.value = null
}

async function toggleAutoPilot() { await setAutoPilot(!autoPilotEnabled.value) }
async function setAutoPilot(en: boolean) {
  if (en && !aiConfigReady.value) { ElMessage.warning('请先在「剧情模型」保存 API Key 后再开启自动闭环'); return }
  if (en && !activeDevice.value?.connected) { ElMessage.warning('当前控制的真机未在线，自动闭环需要一个在线的真机'); return }
  autoPilotBusy.value = true
  try {
    const r: any = await apiPost('/api/autopilot/toggle', { enabled: en, deviceId: activeDevice.value?.id || '' })
    autoPilotEnabled.value = !!r?.enabled
    autoPilotDeviceId.value = autoPilotEnabled.value ? String(r?.deviceId || activeDevice.value?.id || '').trim() : ''
    if (autoPilotEnabled.value && autoPilotDeviceId.value) {
      syncActiveDeviceFromRuntime(autoPilotDeviceId.value, 'autopilot-status')
    }
  } catch (e: any) {
    ElMessage.error(e?.message || '自动闭环切换失败')
  } finally {
    autoPilotBusy.value = false
  }
  syncAutoPilotStreamState()
}
// ---------- 玩法实时循环（play-driver SSE）----------
// 后端 playDriver 把「点一下震一下」改成持续按阶段+传感器驱动真机；这里订阅它的每一拍/阶段/旁白。
const livePlay = reactive<{ running: boolean; playId: string; title: string; capability: string; deviceId: string; phaseName: string; phaseIndex: number; totalPhases: number; intensity: number; ceiling: number; looping: boolean; tick: number }>({ running: false, playId: '', title: '', capability: 'strength', deviceId: '', phaseName: '', phaseIndex: 0, totalPhases: 4, intensity: 0, ceiling: 255, looping: false, tick: 0 })
let playStream: EventSource | null = null

// 当前真机强度（无论路线A引擎tick / 路线B导演直接下发都实时跳动），让用户一眼对得上号。
const liveStrength = reactive<{ value: number; ceiling: number; route: string; at: number }>({ value: 0, ceiling: 255, route: 'idle', at: 0 })
// 电击通道（capability=shock）：和震动分开，单独显示自己的值/封顶，电击是一次性脉冲，回落快
const liveShock = reactive<{ value: number; ceiling: number; route: string; at: number }>({ value: 0, ceiling: 76, route: 'idle', at: 0 })
const playAdvancedOpen = ref(false)
const liveShockPct = computed(() => Math.round((Math.max(0, Math.min(255, liveShock.value)) / Math.max(1, liveShock.ceiling)) * 100))
const liveShockTone = computed(() => tone255(liveShock.value))
const liveShockRouteLabel = computed(() => {
  if (liveShock.route === 'game') return '玩法真规则'
  if (liveShock.route === 'director') return '导演同步'
  if (liveShock.route === 'stop') return '已停'
  return '待机'
})
// 真机首次被「导演模式」激活时广播一次活动，页面输出卡和插件 HUD 都能跟上状态。
const hudExpandedForActive = ref(false)
const liveStrengthPct = computed(() => Math.round((Math.max(0, Math.min(255, liveStrength.value)) / Math.max(1, liveStrength.ceiling)) * 100))
const liveStrengthTone = computed(() => tone255(liveStrength.value))
const liveStrengthRouteLabel = computed(() => {
  if (liveStrength.route === 'game') return '玩法真规则'
  if (liveStrength.route === 'director') return '导演同步'
  if (liveStrength.route === 'stop') return '已停'
  return '待机'
})
const activeDeviceBattery = computed(() => {
  const raw = activeDevice.value?.data?.battery ?? activeDevice.value?.preview?.battery ?? activeDevice.value?.battery
  const value = Number(raw)
  return Number.isFinite(value) ? value : null
})
const activeDeviceBatteryPct = computed(() => Math.max(0, Math.min(100, Math.round(Number(activeDeviceBattery.value ?? 0)))))
const activeDeviceBatteryLabel = computed(() => activeDeviceBattery.value === null ? '--%' : `${activeDeviceBatteryPct.value}%`)
const activeDeviceTransportLabel = computed(() => String(activeDevice.value?.data?.transport || activeDevice.value?.transport || 'mqtt').toUpperCase())
const activeDeviceShortLabel = computed(() => {
  if (!activeDevice.value) return '无真机'
  const label = String(activeDevice.value?.name || activeDevice.value?.nickname || activeDevice.value?.id || '真机').trim()
  const tail = label.match(/([a-z0-9]{4})$/i)?.[1]
  if (tail && label.length > 10) return `设备-${tail}`
  return label.length > 12 ? `${label.slice(0, 7)}...${label.slice(-4)}` : label
})
const cockpitTone = computed(() => {
  const source = effectiveControlSource.value
  if (!activeDevice.value?.connected) return 'idle'
  if (source.kind === 'play') return 'play'
  if (source.kind === 'autopilot') return 'auto'
  if (source.kind === 'bridge') return 'bridge'
  if (source.kind === 'external' || source.kind === 'panel') return 'warn'
  return 'ready'
})
const cockpitModeTitle = computed(() => {
  const source = effectiveControlSource.value
  if (source.kind === 'play') return '本地玩法接管'
  if (source.kind === 'autopilot') return runtimeAutoPilotStatus.value.busy ? '小念正在锁定' : 'AI 体感闭环'
  if (source.kind === 'bridge') return '酒馆桥接占用'
  if (source.kind === 'external' || source.kind === 'panel') return '外部控制活跃'
  if (!activeDevice.value?.connected) return '等待真机'
  return 'AI NPC 自主导演'
})
const cockpitModeHint = computed(() => {
  const source = effectiveControlSource.value
  if (source.kind === 'play') {
    const phase = livePlay.running ? `第 ${livePlay.phaseIndex + 1}/${livePlay.totalPhases} 段 · ${livePlay.phaseName || '运行中'}` : runtimePlayStatus.value.title
    return `${phase} · ${playStopRawSummary.value}`
  }
  if (source.kind === 'autopilot') {
    return runtimeAutoPilotStatus.value.yieldingToPlay
      ? `让位：${runtimeAutoPilotStatus.value.yieldPlayTitle}`
      : `体感闭环 · ${runtimeAutoPilotStatus.value.fireCount} 次`
  }
  if (source.kind === 'bridge') return '酒馆剧情承接中'
  if (source.kind === 'external' || source.kind === 'panel') return `${source.ownerText} 控制中`
  if (!activeDevice.value?.connected) return '接入真机后启用'
  return aiConfigReady.value ? 'AI自由控档 · 玩法接管' : '先保存剧情模型'
})
const cockpitDeviceTone = computed(() => activeDevice.value?.connected ? (activeDeviceBattery.value !== null && activeDeviceBattery.value <= 20 ? 'warn' : 'ok') : 'idle')
const cockpitDeviceLabel = computed(() => String(activeDevice.value?.name || activeDevice.value?.nickname || activeDevice.value?.id || '未接入真机'))
const cockpitDeviceMeta = computed(() => {
  if (!activeDevice.value) return '没有可控设备'
  const transport = String(activeDevice.value?.data?.transport || activeDevice.value?.transport || 'mqtt').toUpperCase()
  const battery = activeDeviceBattery.value === null ? '' : ` · ${activeDeviceBattery.value}%`
  return activeDevice.value.connected ? `${transport}${battery}` : `离线 · ${transport}`
})
const cockpitDeviceCompactLabel = computed(() => {
  if (!activeDevice.value) return '无真机'
  if (!activeDevice.value.connected) return `${activeDeviceShortLabel.value} · 离线`
  return `${activeDeviceShortLabel.value} · ${activeDeviceTransportLabel.value} · ${activeDeviceBatteryLabel.value}`
})
const cockpitOutputTone = computed(() => {
  const maxValue = Math.max(liveStrength.value, liveShock.value)
  if (maxValue <= 0) return 'idle'
  const tone = tone255(maxValue)
  return tone === 'ok' ? 'ok' : tone
})
const cockpitOutputSummary = computed(() => `震 ${liveStrength.value}/${liveStrength.ceiling} · 电 ${liveShock.value}/${liveShock.ceiling}`)
const cockpitOutputMeta = computed(() => {
  if (liveStrength.value > 0 && liveShock.value > 0) return '双通道运行中'
  if (liveStrength.value > 0) return liveStrengthRouteLabel.value
  if (liveShock.value > 0) return liveShockRouteLabel.value
  return '待机回零'
})
const cockpitSensorTone = computed(() => sensorLiveTone.value === 'danger' ? 'danger' : (sensorAlive.value ? 'ok' : 'idle'))
const cockpitSensorSummary = computed(() => sensorAlive.value
  ? `气压 ${sensorPercentCompactLabel(liveDisplay.sp, maxScaleSp.value)} · 踮脚 ${sensorPercentCompactLabel(liveDisplay.tt, maxScaleTt.value)}`
  : '等待感应')
const cockpitSensorCompactSummary = computed(() => sensorAlive.value
  ? `气压${sensorPercentCompactLabel(liveDisplay.sp, maxScaleSp.value)} · 踮脚${sensorPercentCompactLabel(liveDisplay.tt, maxScaleTt.value)}`
  : '等待感应')
const cockpitSensorMeta = computed(() => sensorAlive.value ? `${sensorSourceLabel.value} · ${sensorLiveAgeLabel.value}` : '真机感应或预设触发后更新')
function applyStrength(v: number, ceiling: number, route: string) {
  liveStrength.value = Math.max(0, Math.min(255, Math.round(Number(v) || 0)))
  // 封顶要真能写进 0/1 这种极低值：用 null 判空而不是 `||`，否则 0 被当成假值沿用旧封顶，
  // 表现为「上限已保存生效，但当前强度封顶还卡在旧的 128」。
  const cNum = Number(ceiling)
  liveStrength.ceiling = (ceiling == null || Number.isNaN(cNum)) ? liveStrength.ceiling : Math.max(1, Math.min(255, cNum))
  liveStrength.route = String(route || 'idle')
  liveStrength.at = Date.now()
  // 对话自主玩法（路线B·导演）一旦让真机动起来，通知实时状态承接层刷新焦点。
  if (route === 'director' && liveStrength.value > 0 && !hudExpandedForActive.value) {
    hudExpandedForActive.value = true
    try { window.dispatchEvent(new CustomEvent('cp:device-active', { detail: { route } })) } catch {}
  } else if (route === 'idle' || route === 'stop' || liveStrength.value === 0) {
    hudExpandedForActive.value = false
  }
}
// 电击通道：与震动同样的 null-判空写封顶规则，value>0 时也通知状态承接层。
function applyShock(v: number, ceiling: number, route: string) {
  liveShock.value = Math.max(0, Math.min(255, Math.round(Number(v) || 0)))
  const cNum = Number(ceiling)
  liveShock.ceiling = (ceiling == null || Number.isNaN(cNum)) ? liveShock.ceiling : Math.max(1, Math.min(255, cNum))
  liveShock.route = String(route || 'idle')
  liveShock.at = Date.now()
  if (route === 'director' && liveShock.value > 0 && !hudExpandedForActive.value) {
    hudExpandedForActive.value = true
    try { window.dispatchEvent(new CustomEvent('cp:device-active', { detail: { route } })) } catch {}
  } else if (route === 'idle' || route === 'stop' || liveShock.value === 0) {
    // 电击回落到 0 不强行收 HUD（震动通道可能在保持中）
  }
}
const playIntensityPct = computed(() => Number((((Math.max(0, Math.min(255, livePlay.intensity)) / Math.max(1, livePlay.ceiling)) * 100)).toFixed(1)))
const liveSpNormalized = computed(() => normalizedValue(liveDisplay.sp, maxScaleSp.value))
const playUsesPressureLoop = computed(() => {
  if (!livePlay.running) return false
  if (livePlay.capability && livePlay.capability !== 'strength') return false
  return !livePlay.playId || EDGING_PLAY_IDS.has(livePlay.playId)
})
const playRuntimeDevice = computed(() => {
  const targetId = String(livePlay.deviceId || '').trim()
  if (!targetId) return null
  return devices.value.find((device) => String(device?.id || '').trim() === targetId) || null
})
const playRuntimeDeviceLabel = computed(() => String(
  playRuntimeDevice.value?.name
  || playRuntimeDevice.value?.nickname
  || livePlay.deviceId
  || activeDevice.value?.name
  || activeDevice.value?.nickname
  || activeDevice.value?.id
  || '当前真机',
))
const playCapabilityLabel = computed(() => livePlay.capability === 'shock' ? '电击通道' : '震动通道')
const playModeLabel = computed(() => {
  if (playUsesPressureLoop.value) return '气压闭环 · 寸止判定'
  if (livePlay.looping) return '持续节拍回路'
  return '剧情保持回路'
})
const playTelemetry = reactive<{
  baselineRaw: number | null
  currentRaw: number | null
  currentPercent: number | null
  pressureScale: number | null
  squeezePercent: number | null
  stopPercent: number | null
  stopRaw: number | null
  gapPercent: number | null
  rawGap: number | null
}>({
  baselineRaw: null,
  currentRaw: null,
  currentPercent: null,
  pressureScale: null,
  squeezePercent: null,
  stopPercent: null,
  stopRaw: null,
  gapPercent: null,
  rawGap: null,
})
function resetPlayTelemetry() {
  playTelemetry.baselineRaw = null
  playTelemetry.currentRaw = null
  playTelemetry.currentPercent = null
  playTelemetry.pressureScale = null
  playTelemetry.squeezePercent = null
  playTelemetry.stopPercent = null
  playTelemetry.stopRaw = null
  playTelemetry.gapPercent = null
  playTelemetry.rawGap = null
}
function mergePlayTelemetry(source: any) {
  if (!source || typeof source !== 'object') return
  if ('baselinePressureRaw' in source) playTelemetry.baselineRaw = optionalNumber(source.baselinePressureRaw)
  if ('currentPressureRaw' in source) playTelemetry.currentRaw = optionalNumber(source.currentPressureRaw)
  if ('currentPressure' in source) playTelemetry.currentPercent = optionalNumber(source.currentPressure)
  if ('pressureScale' in source) playTelemetry.pressureScale = optionalNumber(source.pressureScale)
  if ('squeezePressure' in source) playTelemetry.squeezePercent = optionalNumber(source.squeezePressure)
  if ('stopPressure' in source) playTelemetry.stopPercent = optionalNumber(source.stopPressure)
  if ('stopPressureRaw' in source) playTelemetry.stopRaw = optionalNumber(source.stopPressureRaw)
  if ('gapToStop' in source) playTelemetry.gapPercent = optionalNumber(source.gapToStop)
  if ('rawGapToStop' in source) playTelemetry.rawGap = optionalNumber(source.rawGapToStop)
}
const playStopPercent = computed(() => {
  if (!playUsesPressureLoop.value) return null
  // 停止线永远是「本底 + 当前寸止阈值」。不要优先复用上一拍 telemetry.stopPercent，
  // 否则用户拖动阈值后 UI 会等下一拍才变化，看起来像滑块没有生效。
  return Number((engineParams.baseline + engineParams.crit).toFixed(SENSOR_PERCENT_DIGITS))
})
const playStopRawThreshold = computed(() => {
  if (playStopPercent.value === null) return null
  return rawValueForPercent(playStopPercent.value, playTelemetry.pressureScale ?? maxScaleSp.value)
})
const playCurrentRawValue = computed(() => playTelemetry.currentRaw ?? liveDisplay.sp)
const playCurrentPercentValue = computed(() => playTelemetry.currentPercent ?? liveSpNormalized.value)
const playBaselineRawValue = computed(() => {
  if (playTelemetry.baselineRaw !== null) return Number(playTelemetry.baselineRaw.toFixed(1))
  const scale = playTelemetry.pressureScale ?? maxScaleSp.value
  return rawValueForPercent(engineParams.baseline, scale)
})
const playStopGuideTone = computed<'info' | 'warn' | 'danger'>(() => {
  if (!playUsesPressureLoop.value) return 'info'
  if (playStopPercent.value === null) return 'info'
  if (playStopPercent.value > 100) return 'danger'
  if (playStopPercent.value >= 92) return 'warn'
  return 'info'
})
const playStopRawHeadline = computed(() => {
  if (playStopRawThreshold.value === null) return '--'
  return formatSensorValue(playStopRawThreshold.value)
})
const playScaleRawHeadline = computed(() => formatSensorValue(playTelemetry.pressureScale ?? maxScaleSp.value))
const playStopRawSummary = computed(() => {
  if (!playUsesPressureLoop.value) return '当前玩法按节拍推进'
  if (playStopPercent.value === null) return '等待本底后计算停止线'
  if (playStopPercent.value > 100) return `停止线需原始 ${playStopRawHeadline.value}，当前不可达`
  return `停止原始线约 ${playStopRawHeadline.value}`
})
const playSqueezeValue = computed(() => {
  if (playTelemetry.squeezePercent !== null) return Number(playTelemetry.squeezePercent.toFixed(SENSOR_PERCENT_DIGITS))
  if (liveSpNormalized.value === null) return null
  return Number((liveSpNormalized.value - engineParams.baseline).toFixed(SENSOR_PERCENT_DIGITS))
})
const playThresholdGap = computed(() => {
  if (playSqueezeValue.value === null) return null
  return Number((engineParams.crit - playSqueezeValue.value).toFixed(SENSOR_PERCENT_DIGITS))
})
const playSqueezeHeadline = computed(() => playSqueezeValue.value === null ? '--' : `${playSqueezeValue.value.toFixed(SENSOR_PERCENT_DIGITS)}%`)
const playCurrentRawHeadline = computed(() => formatSensorValue(playCurrentRawValue.value))
const playCurrentPercentHeadline = computed(() => playCurrentPercentValue.value === null ? '--' : `${playCurrentPercentValue.value.toFixed(SENSOR_PERCENT_DIGITS)}%`)
const playBaselineRawHeadline = computed(() => playBaselineRawValue.value === null ? '--' : formatSensorValue(playBaselineRawValue.value))
const playRawGapValue = computed(() => {
  if (playStopRawThreshold.value === null || playCurrentRawValue.value === null) return null
  return Number((playStopRawThreshold.value - playCurrentRawValue.value).toFixed(1))
})
const playRawGapHeadline = computed(() => {
  if (playRawGapValue.value === null) return '--'
  if (playStopPercent.value !== null && playStopPercent.value > 100) return `差 ${formatSensorValue(playRawGapValue.value)}`
  if (playRawGapValue.value <= 0) return `超 ${formatSensorValue(Math.abs(playRawGapValue.value))}`
  return `差 ${formatSensorValue(playRawGapValue.value)}`
})
const playRawGapSummary = computed(() => {
  if (!playUsesPressureLoop.value) return '当前玩法按节拍推进'
  if (playRawGapValue.value === null) return '等待原始感应进入玩法判定'
  if (playStopPercent.value !== null && playStopPercent.value > 100) return `当前100%线下还差原始 ${formatSensorValue(playRawGapValue.value)}`
  if (playRawGapValue.value <= 0) return `原始已越线 ${formatSensorValue(Math.abs(playRawGapValue.value))}`
  return `离寸止还差原始 ${formatSensorValue(playRawGapValue.value)}`
})
const playCritRawDelta = computed(() => rawValueForPercent(engineParams.crit, playTelemetry.pressureScale ?? maxScaleSp.value))
const playCritRawDeltaHeadline = computed(() => playCritRawDelta.value === null ? '--' : formatSensorValue(playCritRawDelta.value))
const playCriticalFormula = computed(() => {
  if (!playUsesPressureLoop.value) return '当前玩法不走气压停止线'
  return `停止线 = 本底 ${playBaselineRawHeadline.value} + 阈值 ${playCritRawDeltaHeadline.value} = 原始 ${playStopRawHeadline.value}`
})
const playCriticalHint = computed(() => {
  if (!playUsesPressureLoop.value) return '当前玩法主要按剧情保持窗口和节拍推进。'
  return `调低更早停，调高更晚停；当前 ${engineParams.crit.toFixed(SENSOR_PERCENT_DIGITS)}% 等于原始增加 ${playCritRawDeltaHeadline.value}。`
})
const playThresholdHeadline = computed(() => {
  if (playThresholdGap.value === null) return '--'
  if (playStopPercent.value !== null && playStopPercent.value > 100) return '不可达'
  if (playThresholdGap.value <= 0) return `超 ${Math.abs(playThresholdGap.value).toFixed(SENSOR_PERCENT_DIGITS)}%`
  return `${playThresholdGap.value.toFixed(SENSOR_PERCENT_DIGITS)}%`
})
const playThresholdTone = computed(() => {
  if (playThresholdGap.value === null) return 'idle'
  if (playStopPercent.value !== null && playStopPercent.value > 100) return 'danger'
  if (playThresholdGap.value <= 0) return 'danger'
  if (playThresholdGap.value <= 8) return 'warn'
  return 'ok'
})
const playThresholdText = computed(() => {
  if (!playUsesPressureLoop.value) return '当前玩法主要按剧情保持窗口和节拍推进，不走这套气压停止线。'
  if (playThresholdGap.value === null) return '等待气压感应进入玩法判定。'
  if (playStopPercent.value !== null && playStopPercent.value > 100) return `当前本底 + 阈值 = ${playStopPercent.value.toFixed(SENSOR_PERCENT_DIGITS)}%，已经超过 100%，按现在上限会先封顶，停止线不可达。`
  if (playThresholdGap.value <= 0) return `已经越过停止线 ${Math.abs(playThresholdGap.value).toFixed(SENSOR_PERCENT_DIGITS)}%，下一拍会优先停机。`
  return `距离寸止还差 ${playThresholdGap.value.toFixed(SENSOR_PERCENT_DIGITS)}%，现在还能继续往上推。`
})
const playThresholdContextLabel = computed(() => playUsesPressureLoop.value ? '离寸止' : '控制回路')
const playThresholdContextHeadline = computed(() => playUsesPressureLoop.value ? playThresholdHeadline.value : playModeLabel.value)
const playThresholdContextNote = computed(() => {
  if (playUsesPressureLoop.value) {
    return `本底原始 ${playBaselineRawHeadline.value} · 折算 ${engineParams.baseline.toFixed(SENSOR_PERCENT_DIGITS)}%`
  }
  return `${playRuntimeDeviceLabel.value} · ${playCapabilityLabel.value}`
})
const playSensorHeadline = computed(() => playUsesPressureLoop.value ? `当前原始 ${playCurrentRawHeadline.value} · 折算 ${playCurrentPercentHeadline.value}` : `当前设备 ${playRuntimeDeviceLabel.value}`)
const playSqueezeSummary = computed(() => playUsesPressureLoop.value ? `相对本底 ${playSqueezeHeadline.value} · 停止线 ${playStopRawHeadline.value}` : playStopRawSummary.value)
const playThresholdTrackOverflow = computed(() => {
  if (playStopRawThreshold.value === null) return false
  const scale = Math.max(1, Number(playTelemetry.pressureScale ?? maxScaleSp.value) || 100)
  return playStopRawThreshold.value > scale
})
const playThresholdTrackCurrentPct = computed(() => {
  const scale = Math.max(1, Number(playTelemetry.pressureScale ?? maxScaleSp.value) || 100)
  const raw = playCurrentRawValue.value
  if (raw === null) return 0
  return Math.max(0, Math.min(100, Number((((Number(raw) / scale) * 100)).toFixed(2))))
})
const playThresholdTrackBaselinePct = computed(() => {
  const scale = Math.max(1, Number(playTelemetry.pressureScale ?? maxScaleSp.value) || 100)
  const raw = playBaselineRawValue.value
  if (raw === null) return 0
  return Math.max(0, Math.min(100, Number((((Number(raw) / scale) * 100)).toFixed(2))))
})
const playThresholdTrackStopPct = computed(() => {
  const scale = Math.max(1, Number(playTelemetry.pressureScale ?? maxScaleSp.value) || 100)
  const raw = playStopRawThreshold.value
  if (raw === null) return 0
  return Math.max(0, Math.min(100, Number((((Number(raw) / scale) * 100)).toFixed(2))))
})
const playThresholdTrackHint = computed(() => {
  if (!playUsesPressureLoop.value) return '当前玩法不走这套气压停止线。'
  if (playStopRawThreshold.value === null) return '等待本底后再算停止线。'
  if (playThresholdTrackOverflow.value) return `本底原始 ${playBaselineRawHeadline.value}；当前 100% 线下，停止线已经被推到右侧范围外。`
  return `本底原始 ${playBaselineRawHeadline.value}；把 100% 线调高时，右侧停止线会继续往右挪。`
})
const playHoldWindowLabel = computed(() => engineParams.holdMs <= 0 ? '持续' : `${(engineParams.holdMs / 1000).toFixed(1)}s`)
const playHoldChipText = computed(() => engineParams.holdMs <= 0
  ? '当前强度会持续保持，直到下一次剧情意图或寸止打断'
  : `当前强度最多保持 ${(engineParams.holdMs / 1000).toFixed(1)}s，之后交回传感器节奏`)
const playHoldWindowMeta = computed(() => engineParams.holdMs <= 0
  ? '真机正按这一拍的意图持续保持，直到下次剧情指令或寸止打断。'
  : `真机正按这一拍的意图保持 ${(engineParams.holdMs / 1000).toFixed(1)}s，窗口结束后会自动交回传感器节奏。`)

// 玩法引擎参数（看得见、调得动）：剧情意图 + 保持窗口 + 交回传感器后的自动回路。
const engineParams = reactive<{ intent: number; ceiling: number; baseline: number; crit: number; dwellMs: number; holdMs: number; ramp: number; lowDelay: number; maxI: number; gradual: number; sensitivity: number }>({ intent: 0, ceiling: 255, baseline: 0, crit: 20, dwellMs: 1500, holdMs: 2000, ramp: 12, lowDelay: 5, maxI: 50, gradual: 2, sensitivity: 1 })
const playCfgSaving = ref(false)
const playCfgError = ref('')
function applyConfig(d: any) {
  if (!d) return
  engineParams.intent = Math.round(Number(d.intentTarget) || 0)
  engineParams.ceiling = Math.max(1, Number(d.ceiling) || engineParams.ceiling)
  engineParams.baseline = Number((Number(d.baselinePressure) || 0).toFixed(SENSOR_PERCENT_DIGITS))
  engineParams.crit = Number((Number(d.criticalPressure) || 0).toFixed(SENSOR_PERCENT_DIGITS))
  engineParams.dwellMs = Math.round(Number(d.edgingDwellMs) || 0)
  engineParams.holdMs = Math.round(Number(d.edgingHoldMs) || 0)
  engineParams.ramp = Number((Number(d.intentRampRate || d.rampRate) || 0).toFixed(1))
  engineParams.lowDelay = Number((Number(d.lowPressureDelay) || 0).toFixed(1))
  engineParams.maxI = Math.round(Number(d.maxMotorIntensity) || 0)
  engineParams.gradual = Number((Number(d.gradualIncrease) || 0).toFixed(1))
  engineParams.sensitivity = Number((Number(d.sensitivity) || 1).toFixed(2))
  mergePlayTelemetry(d)
}
let _cfgDebounce: any = null
let _cfgPendingPatch: Record<string, number> = {}
function schedulePlayConfig(patch: Record<string, number>) {
  _cfgPendingPatch = { ..._cfgPendingPatch, ...patch }
  if (_cfgDebounce) clearTimeout(_cfgDebounce)
  _cfgDebounce = setTimeout(() => {
    const mergedPatch = { ..._cfgPendingPatch }
    _cfgPendingPatch = {}
    void savePlayConfig(mergedPatch)
  }, 180)
}
async function savePlayConfig(patch?: Record<string, number>) {
  if (!livePlay.running) return
  const body = (patch && Object.keys(patch).length)
    ? patch
    : {
        intentTarget: engineParams.intent,
        criticalPressure: engineParams.crit,
        edgingDwellMs: engineParams.dwellMs,
        edgingHoldMs: engineParams.holdMs,
        intentRampRate: engineParams.ramp,
        lowPressureDelay: engineParams.lowDelay,
        maxMotorIntensity: engineParams.maxI,
        gradualIncrease: engineParams.gradual,
        sensitivity: engineParams.sensitivity,
  }
  playCfgSaving.value = true
  try {
    await apiPost('/api/chat/play-config', { sessionId: CHAT_SESSION_ID, ...body })
    playCfgError.value = ''
  } catch (e: any) {
    playCfgError.value = e?.message || '参数同步失败'
  } finally { playCfgSaving.value = false }
}
async function fetchPlayConfig() {
  try { const r: any = await fetchJson('/api/chat/play-config?sessionId=' + encodeURIComponent(CHAT_SESSION_ID)); if (r && r.running) applyConfig(r) } catch (_) { /* best-effort */ }
}
function shouldAcceptOutputUpdate(d: any): boolean {
  const eventDeviceId = String(d?.deviceId || '').trim()
  if (!eventDeviceId) return true
  const playDeviceId = livePlay.running ? String(livePlay.deviceId || '').trim() : ''
  if (playDeviceId) return eventDeviceId === playDeviceId
  const focusedDeviceId = String(activeDevice.value?.id || '').trim()
  if (focusedDeviceId) return eventDeviceId === focusedDeviceId
  return true
}
function openPlayStream() {
  closePlayStream(true)
  try {
    playStream = new EventSource('/api/chat/play-stream?sessionId=' + encodeURIComponent(CHAT_SESSION_ID))
    playStream.addEventListener('start', (e: MessageEvent) => { try { const d=JSON.parse(e.data); if (d?.deviceId) syncActiveDeviceFromRuntime(d.deviceId, 'play-stream'); applyPlay(d); if (d) applyStrength(d.intensity, d.ceiling, 'game') } catch (_) {} })
    playStream.addEventListener('phase', (e: MessageEvent) => { try { const d=JSON.parse(e.data); if (d?.deviceId) syncActiveDeviceFromRuntime(d.deviceId, 'play-stream'); applyPlay(d); scrollPlayNotice(d, '进'); if (d) applyStrength(d.intensity, d.ceiling, 'game') } catch (_) {} })
    playStream.addEventListener('tick', (e: MessageEvent) => { try { const d=JSON.parse(e.data); if (d?.deviceId) syncActiveDeviceFromRuntime(d.deviceId, 'play-stream'); applyPlay(d); if (d) applyStrength(d.intensity, d.ceiling, 'game') } catch (_) {} })
    playStream.addEventListener('narration', (e: MessageEvent) => { try { const d=JSON.parse(e.data); if (d && d.reply) { chatMessages.value.push({ role: 'assistant', content: '【按节奏推进】' + String(d.reply) }); chatScrollBottom() } } catch (_) {} })
    playStream.addEventListener('device-output', (e: MessageEvent) => { try { const d=JSON.parse(e.data); if (!d || !shouldAcceptOutputUpdate(d)) return; if (d.capability === 'shock') applyShock(d.value, d.ceiling, d.route); else applyStrength(d.value, d.ceiling, d.route) } catch (_) {} })
    playStream.addEventListener('config', (e: MessageEvent) => { try { applyConfig(JSON.parse(e.data)) } catch (_) {} })
    playStream.addEventListener('end', () => { livePlay.running = false; playCfgError.value = ''; resetPlayTelemetry(); applyStrength(0, liveStrength.ceiling, 'idle') })
  } catch (_) { /* best-effort */ }
}
function closePlayStream(preserveRuntime = false) {
  if (playStream) { try { playStream.close() } catch (_) {}; playStream = null }
  if (!preserveRuntime) {
    livePlay.running = false
    resetPlayTelemetry()
    playCfgError.value = ''
    playAdvancedOpen.value = false
  }
}
function applyPlay(d: any) {
  if (!d) return
  const nextPlayId = String(d.playId || livePlay.playId || '').trim()
  const nextDeviceId = String(d.deviceId || livePlay.deviceId || '').trim()
  const playChanged = !livePlay.running || nextPlayId !== livePlay.playId || nextDeviceId !== livePlay.deviceId
  if (playChanged) {
    playAdvancedOpen.value = false
    playCfgError.value = ''
  }
  Object.assign(livePlay, { running: true, playId: nextPlayId, title: d.title || livePlay.title, capability: String(d.capability || livePlay.capability || 'strength').trim(), deviceId: nextDeviceId, phaseName: d.phaseName || livePlay.phaseName, phaseIndex: Number(d.phaseIndex) || 0, totalPhases: Number(d.totalPhases) || livePlay.totalPhases, intensity: Number(d.intensity) || 0, ceiling: Number(d.ceiling) || livePlay.ceiling, looping: !!d.looping, tick: Number(d.tick) || 0 })
  if (d.engine) mergePlayTelemetry(d.engine)
}
function scrollPlayNotice(d: any, tag: string) { chatMessages.value.push({ role: 'system', content: `🔸 ${tag}阶段「${d.phaseName}」（${d.phaseIndex + 1}/${d.totalPhases}）· 强度 ${d.intensity}/${Math.max(1, d.ceiling)}${d.looping ? ' · 循环边缘中' : ''}` }); chatScrollBottom() }
async function endPlayNow() {
  try { await apiPost('/api/chat/end-play', { sessionId: CHAT_SESSION_ID }) } catch (_) {}
  livePlay.running = false
  resetPlayTelemetry()
  playCfgError.value = ''
  playAdvancedOpen.value = false
}
async function terminatePlay() {
  await stopAll()
  try { await apiPost('/api/chat/end-play', { sessionId: CHAT_SESSION_ID }) } catch (_) {}
  livePlay.running = false
  resetPlayTelemetry()
  playCfgError.value = ''
  playAdvancedOpen.value = false
  applyStrength(0, liveStrength.ceiling, 'idle')
  ElMessage.success('已终止玩法')
}
// ---------- 小念安全上限（与后端 safetyService.clamp 同一份配置）----------
// aiCeiling=0..100 → 后端 voltageMax；小念每次 set_output 都被自动钳到这线下。
const aiCeiling = ref(127)
const aiShockCeiling = ref(76)
const aiCeilingDuration = ref(5000)
const aiCeilingCooldown = ref(3000)
const ceilingOpen = ref(false)
let _aiCeilingBase = { value255: 127, shock255: 76, durationMaxMs: 5000, cooldownMs: 3000 }
const ceilingSaving = ref(false)
const ceilingSaved = ref(true)
const ceilingDirty = ref(false)
function tone255(v: number): 'ok'|'warn'|'danger' { const x = Math.max(0, Math.min(255, Number(v)||0)); if (x>=178) return 'danger'; if (x>=102) return 'warn'; return 'ok' }
const strengthTone = computed(() => tone255(aiCeiling.value))
const shockTone = computed(() => tone255(aiShockCeiling.value))
const ceilingTone = computed(() => { const a = tone255(aiCeiling.value); const b = tone255(aiShockCeiling.value); return a==='danger'||b==='danger' ? 'danger' : (a==='warn'||b==='warn'?'warn':'ok') })
const cockpitSafetyTone = computed(() => ceilingDirty.value ? 'warn' : ceilingTone.value)
const cockpitSafetySummary = computed(() => `震 ${aiCeiling.value}/255 · 电 ${aiShockCeiling.value}/255`)
const cockpitSafetyCompactSummary = computed(() => `震${aiCeiling.value} · 电${aiShockCeiling.value}`)
const cockpitSafetyMeta = computed(() => ceilingDirty.value ? '有改动未保存' : `时长 ${aiCeilingDuration.value}ms · 冷却 ${aiCeilingCooldown.value}ms`)
watch([aiCeiling, aiShockCeiling, aiCeilingDuration, aiCeilingCooldown], () => {
  const same = Number(aiCeiling.value)===_aiCeilingBase.value255 && Number(aiShockCeiling.value)===_aiCeilingBase.shock255 && Number(aiCeilingDuration.value)===_aiCeilingBase.durationMaxMs && Number(aiCeilingCooldown.value)===_aiCeilingBase.cooldownMs
  ceilingDirty.value = !same; ceilingSaved.value = same
})
function resetCeilingDirty() {
  aiCeiling.value = _aiCeilingBase.value255
  aiShockCeiling.value = _aiCeilingBase.shock255
  aiCeilingDuration.value = _aiCeilingBase.durationMaxMs
  aiCeilingCooldown.value = _aiCeilingBase.cooldownMs
  ceilingDirty.value = false; ceilingSaved.value = true
}
async function loadCeiling() {
  try {
    const r: any = await fetchJson('/api/safety/config')
    const cfg = r?.config || {}
    // 后端按 0-100 存；UI 一律用 0-255 真机档位，边界换算。
    const safe255 = (k: string, fb: number) => {
      const raw = Number(cfg[k])
      if (!Number.isFinite(raw)) return fb
      return Math.max(0, Math.min(255, Math.round((raw / 100) * 255)))
    }
    const v255 = cfg.strengthMax !== undefined ? safe255('strengthMax', 127) : (cfg.voltageMax !== undefined ? safe255('voltageMax', 127) : _aiCeilingBase.value255)
    const sh255 = cfg.shockMax !== undefined ? safe255('shockMax', 76) : _aiCeilingBase.shock255
    _aiCeilingBase = { value255: v255, shock255: sh255, durationMaxMs: Number(cfg.durationMaxMs ?? 5000), cooldownMs: Number(cfg.cooldownMs ?? 3000) }
    aiCeiling.value = _aiCeilingBase.value255
    aiShockCeiling.value = _aiCeilingBase.shock255
    aiCeilingDuration.value = _aiCeilingBase.durationMaxMs
    aiCeilingCooldown.value = _aiCeilingBase.cooldownMs
    ceilingDirty.value = false; ceilingSaved.value = true
    // 同步当前强度封顶，避免页面打开时强度条封顶停在默认值
    applyStrength(liveStrength.value, _aiCeilingBase.value255, liveStrength.route)
  } catch (_) { /* best-effort */ }
}
async function saveCeiling() {
  ceilingSaving.value = true
  try {
    // 0-255 真机档位 → 后端 0-100 口径落库；震动/电击分别存。
    const v255 = Math.max(0, Math.min(255, Math.round(Number(aiCeiling.value) || 0)))
    const sh255 = Math.max(0, Math.min(255, Math.round(Number(aiShockCeiling.value) || 0)))
    const r: any = await apiPost('/api/safety/config', {
      voltageMax: Math.max(0, Math.min(100, Math.round((v255 / 255) * 100))),
      strengthMax: Math.max(0, Math.min(100, Math.round((v255 / 255) * 100))),
      shockMax: Math.max(0, Math.min(100, Math.round((sh255 / 255) * 100))),
      durationMaxMs: Math.max(200, Math.min(30000, Number(aiCeilingDuration.value) || 5000)),
      cooldownMs: Math.max(200, Math.min(60000, Number(aiCeilingCooldown.value) || 3000)),
      capability: 'strength',
    })
    const cfg = r?.config || {}
    const safe255 = (k: string, fb: number) => {
      const raw = Number(cfg[k])
      if (!Number.isFinite(raw)) return fb
      return Math.max(0, Math.min(255, Math.round((raw / 100) * 255)))
    }
    const savedS = cfg.strengthMax !== undefined ? safe255('strengthMax', v255) : (cfg.voltageMax !== undefined ? safe255('voltageMax', v255) : v255)
    const savedSh = cfg.shockMax !== undefined ? safe255('shockMax', sh255) : sh255
    _aiCeilingBase = { value255: savedS, shock255: savedSh, durationMaxMs: Number(cfg.durationMaxMs ?? aiCeilingDuration.value), cooldownMs: Number(cfg.cooldownMs ?? aiCeilingCooldown.value) }
    aiCeiling.value = _aiCeilingBase.value255
    aiShockCeiling.value = _aiCeilingBase.shock255
    aiCeilingDuration.value = _aiCeilingBase.durationMaxMs
    aiCeilingCooldown.value = _aiCeilingBase.cooldownMs
    ceilingDirty.value = false; ceilingSaved.value = true
    // 立即把新封顶刷进「当前真机强度」显示——否则要等到下一次 tick/导演保持才更新，
    // 用户会看到「已保存生效」但强度封顶仍停在旧值（如 71）的错觉。
    applyStrength(liveStrength.value, savedS, liveStrength.route)
    ElMessage.success(`上限已保存：震动 ≤ ${savedS}/255 · 电击 ≤ ${savedSh}/255`)
  } catch (e: any) {
    ElMessage.error(e?.message || '上限保存失败')
  } finally {
    ceilingSaving.value = false
  }
}
function openAutoPilotStream() {
  closeAutoPilotStream()
  try {
    autoPilotEventSource = new EventSource('/api/autopilot/stream')
    autoPilotEventSource.addEventListener('status', (e: MessageEvent) => { try { const d = JSON.parse(e.data); autoPilotEnabled.value = !!d.enabled; autoPilotFireCount.value = Number(d.fireCount) || 0; autoPilotDeviceId.value = autoPilotEnabled.value ? String(d?.deviceId || '').trim() : ''; if (d?.enabled && d?.deviceId) syncActiveDeviceFromRuntime(d.deviceId, 'autopilot-status') } catch (_) {} })
    autoPilotEventSource.addEventListener('output', (e: MessageEvent) => { try { void onAutoOutput(JSON.parse(e.data)) } catch (_) {} })
    autoPilotEventSource.addEventListener('fail', (e: MessageEvent) => { try { const d = JSON.parse(e.data); ElMessage.warning(`自动闭环出错：${d?.message || ''}`) } catch (_) {} })
  } catch (_) { /* best-effort */ }
}
function closeAutoPilotStream() { if (autoPilotEventSource) { try { autoPilotEventSource.close() } catch (_) {}; autoPilotEventSource = null } }
function syncAutoPilotStreamState() {
  if (autoPilotEnabled.value) {
    if (!autoPilotEventSource) openAutoPilotStream()
    return
  }
  closeAutoPilotStream()
}
function applyRuntimeSummary() {
  const autoPilot = summaryAutoPilot.value
  if (autoPilot) {
    autoPilotEnabled.value = !!autoPilot.enabled
    autoPilotFireCount.value = Number(autoPilot.fireCount) || 0
    autoPilotDeviceId.value = autoPilotEnabled.value ? String(autoPilot.deviceId || '').trim() : ''
  }

  const localPlay = summaryLocalPlay.value
  if (localPlay?.running) {
    applyPlay(localPlay)
    applyStrength(Number(localPlay.intensity) || 0, Number(localPlay.ceiling) || liveStrength.ceiling, 'game')
  }
}
async function onAutoOutput(d: any) {
  if (!d) return
  const reply = String(d.reply || '').trim()
  if (reply) { chatMessages.value.push({ role: 'assistant', content: '【自动·按体感】' + reply }); chatScrollBottom() }
  if (Array.isArray(d.commands) && d.commands.length > 0) {
    const okCount = d.commands.filter((cmd: any) => cmd?.result?.ok !== false).length
    const failCount = d.commands.length - okCount
    await loadDeviceCommands(String(autoPilotDeviceId.value || activeDevice.value?.id || '').trim())
    if (okCount > 0 && failCount === 0) {
      ElMessage.success(`小念按体感信号自动推进剧情并下发 ${okCount} 条指令`)
    } else if (okCount > 0) {
      ElMessage.warning(`小念推进了剧情：${okCount} 条已下发，${failCount} 条未落地`)
    } else {
      ElMessage.warning('小念推进了剧情，但本轮设备指令未实际落地')
    }
  } else if (reply) {
    ElMessage.info('小念按体感信号推进了一段剧情')
  }
}
onMounted(async () => {
  window.addEventListener(ACTIVE_DEVICE_SYNC_EVENT, handleExternalActiveDevice as EventListener)
  syncExternalTheme(false)
  themeObserver = new MutationObserver(() => syncExternalTheme())
  const observerOptions = { attributes: true, attributeFilter: [...EXTERNAL_THEME_ATTRIBUTES, 'class', 'style'] }
  themeObserver.observe(document.documentElement, observerOptions)
  themeObserver.observe(document.body, observerOptions)
  systemThemeMedia.addEventListener('change', handleSystemThemeChange)
  await refreshAll(false, true)
  await loadDeviceCommands()
  await initializeLiquidGlass()
  if (aiConfigReady.value) await chatLoadHistory()
  if (route.query.step === 'provision') await openProvision()
  timer = window.setInterval(() => { void refreshAll(true); void loadDeviceCommands() }, 5000)
  await loadSensorSnapshot()
  sensorPollTimer = window.setInterval(() => { void loadSensorSnapshot() }, 2000)
  openSensorStream()
  openPlayStream()
  void fetchPlayConfig()
  void loadSensorScale()
  void loadCeiling()
  liveClockTimer = window.setInterval(() => { liveClock.value = Date.now() }, 250)
  syncAutoPilotStreamState()
})

watch([devices, recommendedDevice], () => {
  syncActiveDeviceSelection()
}, { immediate: true })

watch(controlSourceSignature, (next, prev) => {
  if (!prev || !next || next === prev) return
  const source = effectiveControlSource.value
  if (source.kind === 'play') {
    setNotice(`当前真机已切到「${source.ownerText}」玩法控制。`, 'info')
    return
  }
  if (source.kind === 'autopilot') {
    setNotice(`自动闭环正在控制 ${source.deviceLabel || '当前真机'}。`, 'info')
    return
  }
  if (source.kind === 'bridge' || source.kind === 'external') {
    setNotice(`${source.ownerText} 正在控制 ${source.deviceLabel || '当前真机'}，当前页面已按运行态对齐。`, 'warning')
  }
})

watch(flowPanelOpen, async () => {
  await nextTick()
  scheduleLiquidGlassRebuild()
})

watch(() => route.query.step, async (step) => {
  if (step === 'provision' && !provisionExpanded.value) await openProvision()
})

watch(() => activeDevice.value?.id || '', async (nextId, prevId) => {
  if (nextId === prevId) return
  resetSensorPanel()
  if (!nextId) { deviceCommands.value = []; closeSensorStream(); return }
  await loadSensorSnapshot()
  await loadSensorScale()
  await loadDeviceCommands(nextId)
  openSensorStream()
  broadcastActiveDevice(nextId, 'page-focus')
})

onUnmounted(() => {
  if (timer) { window.clearInterval(timer); timer = null }
  if (sensorPollTimer) { window.clearInterval(sensorPollTimer); sensorPollTimer = null }
  if (liveClockTimer) { window.clearInterval(liveClockTimer); liveClockTimer = null }
  closeSensorStream()
  closePlayStream()
  closeAutoPilotStream()
  if (liquidGlassRebuildTimer) { window.clearTimeout(liquidGlassRebuildTimer); liquidGlassRebuildTimer = null }
  if (heroPointerFrame !== null) { window.cancelAnimationFrame(heroPointerFrame); heroPointerFrame = null }
  window.removeEventListener(ACTIVE_DEVICE_SYNC_EVENT, handleExternalActiveDevice as EventListener)
  systemThemeMedia.removeEventListener('change', handleSystemThemeChange)
  themeObserver?.disconnect()
  themeObserver = null
  liquidGlassRequest += 1
  liquidGlassInstances.forEach((instance) => instance.destroy())
  liquidGlassInstances = []
})
</script>

<style scoped>
.setup-page {
  --ink: #17313b;
  --muted: #5e7580;
  --line: rgba(255, 255, 255, .5);
  --paper: rgba(255, 255, 255, 0.56);
  --soft: rgba(239, 247, 248, 0.66);
  --accent: #087b75;
  /* Type scale — 8 steps, 3 line-heights, 3 weights. glass-style. */
  --t-eyebrow: 11px;
  --t-caption: 12px;
  --t-body-sm: 13px;
  --t-body: 14px;
  --t-title-sm: 15px;
  --t-title: 17px;
  --t-display: 22px;
  --t-page: 28px;
  --lh-tight: 1.25;
  --lh-snug: 1.35;
  --lh-body: 1.55;
  --fw-eyebrow: 700;
  --fw-title: 600;
  --fw-display: 650;
  /* Spacing scale — 4px base. */
  --s-1: 4px;
  --s-2: 8px;
  --s-3: 12px;
  --s-4: 16px;
  --s-5: 20px;
  --s-6: 24px;
  --s-7: 32px;
  width: 100%;
  max-width: 1240px;
  margin: 0 auto;
  padding: var(--s-5) var(--s-6) 132px;
  box-sizing: border-box;
  color: var(--ink);
  font-family: 'Source Han Sans SC', 'PingFang SC', 'Helvetica Neue', sans-serif;
  position: relative;
  isolation: isolate;
  overflow: visible;
  /* Hybrid page tint — frosted glass on top, Honor halos underneath.
     Four soft color washes at the corners (peach, mint, lavender,
     amber) provide the ambient light source for the cards; a near-
     neutral base gradient keeps the page readable. The previous
     all-neutral version felt cold, so this is the deliberate
     frosted + halo blend the design called for. */
  background:
    /* Honor-style colored halos at the four corners act as the ambient
       light source. The glass cards (glass vocabulary) sit on top and
       the corner colors diffuse through their transparency — that is
       what the all-neutral version was missing. No neon halos, no
       conic rings on this page. */
    radial-gradient(60% 50% at 4% 6%, rgba(255, 188, 165, .44) 0%, rgba(255, 188, 165, 0) 62%),
    radial-gradient(56% 50% at 96% 4%, rgba(140, 218, 208, .42) 0%, rgba(140, 218, 208, 0) 62%),
    radial-gradient(52% 48% at 6% 96%, rgba(192, 178, 232, .34) 0%, rgba(192, 178, 232, 0) 62%),
    radial-gradient(60% 54% at 96% 96%, rgba(255, 210, 145, .36) 0%, rgba(255, 210, 145, 0) 62%),
    linear-gradient(180deg, #f1f4f9 0%, #eceff4 45%, #e3e7ee 100%);
  border: 1px solid rgba(255, 255, 255, .28);
  border-radius: 24px;
  box-shadow: 0 1px 0 rgba(255,255,255,.35) inset, 0 30px 60px -30px rgba(31,57,68,.18);
}

.setup-page::before,
.setup-page::after {
  content: '';
  position: absolute;
  pointer-events: none;
  z-index: -1;
}

/* A very subtle top vignette to anchor the hero card visually. The corner
   color halos above do the heavy lifting; this only adds a soft white
   wash that gently tints the very top edge. */
.setup-page::before {
  inset: 0;
  background: radial-gradient(48% 22% at 50% 0%, rgba(255,255,255,.42) 0%, rgba(255,255,255,0) 70%);
  opacity: .42;
}

/* ::after is intentionally empty in light mode. The colored corner halos
   already provide all the ambient color the cards need to feel "lit". */
.setup-page::after {
  inset: 0;
  background: transparent;
  filter: none;
  opacity: 0;
}

.liquid-glass-filter { position: absolute; width: 0; height: 0; overflow: hidden; }
.liquid-scene { display:none; pointer-events:none; }

.hero-glass-stage {
  position:relative;
  isolation:isolate;
  min-width:0;
  max-width:100%;
  overflow:clip;
}

.setup-page.webgl-glass-active {
  isolation:isolate;
}

.setup-page.webgl-glass-active .hero-glass-stage > .liquid-scene {
  display:block;
  position:absolute;
  inset:0;
  z-index:0;
  overflow:hidden;
  border-radius:12px;
}

.setup-page.webgl-glass-active > :not(.liquid-scene):not(.liquid-glass-filter) {
  position:relative;
  z-index:1;
}

.setup-page.webgl-glass-active .hero-glass-stage > .console-hero {
  position:relative;
  z-index:1;
}

.liquid-scene--hero {
  background:
    /* Honor halos sit on top of the WebGL grid; the WebGL material
       refracts the colored washes so the glass picks up the ambient
       light instead of looking flat. */
    radial-gradient(70% 55% at 4% 8%, rgba(255, 188, 165, .55) 0%, rgba(255, 188, 165, 0) 60%),
    radial-gradient(65% 55% at 96% 6%, rgba(140, 218, 208, .5) 0%, rgba(140, 218, 208, 0) 60%),
    radial-gradient(60% 55% at 6% 96%, rgba(192, 178, 232, .42) 0%, rgba(192, 178, 232, 0) 60%),
    radial-gradient(70% 60% at 96% 96%, rgba(255, 210, 145, .46) 0%, rgba(255, 210, 145, 0) 60%),
    repeating-linear-gradient(90deg, transparent 0 92px, rgba(57,112,122,.16) 93px 94px),
    repeating-linear-gradient(0deg, transparent 0 76px, rgba(82,119,142,.12) 77px 78px),
    linear-gradient(90deg, rgba(40,177,151,.18), transparent 34%, rgba(83,111,192,.16) 70%, rgba(185,98,159,.08)),
    linear-gradient(145deg, #dbe9e8, #eef4f4 46%, #e4e8f3);
}

.setup-page.webgl-glass-active .console-hero {
  isolation:isolate;
  overflow:visible !important;
  background:transparent !important;
  border-color:transparent !important;
  backdrop-filter:none !important;
  -webkit-backdrop-filter:none !important;
  box-shadow:none !important;
}

.setup-page.webgl-glass-active .console-hero__guide {
  color:#365560;
}

.setup-page.webgl-glass-active .console-hero__guide p { color:#365560; }

.console-header,
.console-header__actions,
.console-hero__headline,
.console-actions,
.console-card__head,
.model-footer,
.checks-row {
  display: flex;
  align-items: center;
}

.console-header {
  justify-content: space-between;
  min-height: 44px;
  margin-bottom: var(--s-3);
  padding: 0 2px;
}

.flow-dashboard {
  --cockpit-light-x: 38%;
  --cockpit-light-y: -12%;
  --cockpit-light-opacity: .56;
  position: sticky !important;
  top: 12px !important;
  z-index: 80 !important;
  display: grid;
  grid-template-columns: minmax(178px, 1fr) minmax(118px, .48fr) minmax(220px, .9fr) minmax(116px, .46fr) minmax(126px, auto);
  align-items: center;
  gap: 6px;
  min-width: 0;
  max-width: 100%;
  margin: 0 0 var(--s-4);
  padding: 5px;
  isolation: isolate;
  overflow: hidden !important;
  contain: paint;
  border: 1px solid rgba(255,255,255,.72);
  border-radius: 22px;
  background:
    radial-gradient(120% 180% at 12% -40%, rgba(255,255,255,.95), rgba(255,255,255,.28) 42%, transparent 68%),
    linear-gradient(116deg, rgba(255,255,255,.76), rgba(255,255,255,.42) 48%, rgba(224,244,241,.62)),
    rgba(255,255,255,.58);
  box-shadow:
    0 22px 46px rgba(45,69,84,.18),
    inset 0 1px 0 rgba(255,255,255,.92),
    inset 0 -1px rgba(64,98,108,.08),
    inset 0 0 0 1px rgba(255,255,255,.36);
  background-clip: padding-box;
  backdrop-filter: blur(28px) saturate(1.55) contrast(1.04) brightness(1.05);
  -webkit-backdrop-filter: blur(28px) saturate(1.55) contrast(1.04) brightness(1.05);
  transform: translateZ(0);
  transition: background .22s ease, border-color .22s ease, box-shadow .22s ease;
}
.flow-dashboard::before,
.flow-dashboard::after {
  content: '';
  position: absolute;
  inset: 0;
  pointer-events: none;
  border-radius: inherit;
}
.flow-dashboard::before {
  z-index: -1;
  background:
    radial-gradient(52% 110% at 22% -28%, rgba(255,255,255,.72), transparent 62%),
    linear-gradient(106deg, transparent 0%, rgba(255,255,255,.42) 28%, rgba(255,255,255,.08) 43%, transparent 62%);
  mix-blend-mode: screen;
  opacity: .82;
}
.flow-dashboard::after {
  z-index: 2;
  box-shadow:
    inset 0 0 0 1px rgba(255,255,255,.42),
    inset 0 12px 20px rgba(255,255,255,.22),
    inset 0 -18px 22px rgba(28,71,86,.06);
}
.flow-dashboard__glass-band,
.flow-dashboard__glass-specular,
.flow-dashboard__glass-rim {
  position: absolute;
  inset: 0;
  pointer-events: none;
  border-radius: inherit;
}
.flow-dashboard__glass-band {
  inset: 0;
  z-index: 0;
  background:
    linear-gradient(108deg, rgba(255,255,255,0) 0%, rgba(143,242,230,.42) 24%, rgba(120,178,255,.24) 46%, rgba(255,206,160,.22) 63%, rgba(255,255,255,0) 100%),
    radial-gradient(58% 74% at 50% 118%, rgba(52,199,154,.18), transparent 72%);
  background-size: 145% 145%, 100% 100%;
  background-position: 12% 50%, 50% 50%;
  filter: blur(13px) saturate(1.36);
  opacity: .72;
  animation: cockpitGlassDrift 10s ease-in-out infinite alternate;
}
.flow-dashboard__glass-specular {
  z-index: 1;
  background:
    radial-gradient(54% 160% at var(--cockpit-light-x) var(--cockpit-light-y), rgba(255,255,255,.92) 0%, rgba(255,255,255,.34) 28%, transparent 58%),
    radial-gradient(80% 28% at 50% -10%, rgba(255,255,255,.82) 0%, rgba(255,255,255,.28) 34%, transparent 66%),
    radial-gradient(30% 18% at 20% 0%, rgba(255,255,255,.46), transparent 70%),
    linear-gradient(180deg, rgba(255,255,255,.26), transparent 42%);
  opacity: var(--cockpit-light-opacity);
  mix-blend-mode: screen;
  transition: opacity .18s ease;
}
.flow-dashboard__glass-rim {
  z-index: 2;
  padding: 1px;
  background: linear-gradient(145deg, rgba(255,255,255,.92) 0%, rgba(174,232,224,.42) 22%, rgba(98,158,212,.2) 50%, rgba(255,255,255,.72) 76%, rgba(255,255,255,.9) 100%);
  -webkit-mask: linear-gradient(#000 0 0) content-box, linear-gradient(#000 0 0);
  -webkit-mask-composite: xor;
  mask: linear-gradient(#000 0 0) content-box, linear-gradient(#000 0 0);
  mask-composite: exclude;
  opacity: .72;
}
.flow-dashboard > :not(.flow-dashboard__glass-band):not(.flow-dashboard__glass-specular):not(.flow-dashboard__glass-rim) {
  position: relative;
  z-index: 3;
}
:deep(.flow-dashboard > canvas),
:deep(.flow-panel > canvas) {
  position: absolute !important;
  inset: 0 !important;
  left: 0 !important;
  top: 0 !important;
  right: 0 !important;
  bottom: 0 !important;
  width: 100% !important;
  height: 100% !important;
  max-width: none !important;
  z-index: 0 !important;
  pointer-events: none !important;
  border-radius: inherit !important;
  transform: none !important;
}
.setup-page.webgl-cockpit-glass-active .flow-dashboard {
  border-color: rgba(255,255,255,.86);
  background:
    linear-gradient(118deg, rgba(255,255,255,.32), rgba(255,255,255,.13) 46%, rgba(202,243,236,.24)),
    rgba(255,255,255,.18);
  box-shadow:
    0 24px 58px rgba(42,64,76,.22),
    0 4px 18px rgba(255,255,255,.34) inset,
    inset 0 1px 0 rgba(255,255,255,.96),
    inset 0 -18px 30px rgba(38,78,96,.09),
    inset 0 0 0 1px rgba(255,255,255,.42);
  backdrop-filter: blur(18px) saturate(1.72) contrast(1.06) brightness(1.07);
  -webkit-backdrop-filter: blur(18px) saturate(1.72) contrast(1.06) brightness(1.07);
}
.setup-page.webgl-cockpit-glass-active .flow-dashboard::before {
  opacity: .46;
}
.setup-page.webgl-cockpit-glass-active .flow-dashboard::after {
  box-shadow:
    inset 0 0 0 1px rgba(255,255,255,.62),
    inset 0 14px 24px rgba(255,255,255,.3),
    inset 0 -22px 28px rgba(35,74,92,.08);
}
.setup-page.webgl-cockpit-glass-active .flow-dashboard__glass-band {
  filter: blur(18px) saturate(1.55);
  opacity: .58;
}
.setup-page.webgl-cockpit-glass-active .flow-dashboard__glass-specular {
  z-index: 2;
}
.setup-page.webgl-cockpit-glass-active .flow-dashboard__glass-rim {
  z-index: 4;
  opacity: .88;
}
.setup-page.webgl-cockpit-glass-active .flow-dashboard > :not(.flow-dashboard__glass-band):not(.flow-dashboard__glass-specular):not(.flow-dashboard__glass-rim) {
  z-index: 5;
}
.setup-page.webgl-cockpit-glass-active .flow-dashboard__now,
.setup-page.webgl-cockpit-glass-active .flow-dashboard__tile,
.setup-page.webgl-cockpit-glass-active .flow-dashboard__ghost,
.setup-page.webgl-cockpit-glass-active .flow-dashboard__device-pill {
  border-color: rgba(255,255,255,.38);
  background: linear-gradient(180deg, rgba(255,255,255,.32), rgba(255,255,255,.16));
  box-shadow:
    inset 0 1px 0 rgba(255,255,255,.68),
    inset 0 -1px rgba(60,96,108,.08),
    0 5px 14px rgba(42,70,82,.08);
  backdrop-filter: blur(10px) saturate(1.28);
  -webkit-backdrop-filter: blur(10px) saturate(1.28);
}
.setup-page.webgl-cockpit-glass-active .flow-dashboard__tile[data-tone='ok'],
.setup-page.webgl-cockpit-glass-active .flow-dashboard__device-pill[data-tone='ok'] {
  background:
    linear-gradient(180deg, rgba(255,255,255,.3), rgba(255,255,255,.14)),
    rgba(52,199,154,.13);
  border-color: rgba(52,199,154,.28);
}
.setup-page.webgl-cockpit-glass-active .flow-dashboard__tile[data-tone='warn'],
.setup-page.webgl-cockpit-glass-active .flow-dashboard__device-pill[data-tone='warn'] {
  background:
    linear-gradient(180deg, rgba(255,255,255,.3), rgba(255,255,255,.14)),
    rgba(230,161,58,.15);
  border-color: rgba(230,161,58,.3);
}
.setup-page.webgl-cockpit-glass-active .flow-dashboard__tile[data-tone='danger'] {
  background:
    linear-gradient(180deg, rgba(255,255,255,.3), rgba(255,255,255,.14)),
    rgba(220,90,96,.15);
  border-color: rgba(220,90,96,.32);
}
.setup-page.webgl-cockpit-glass-active .flow-dashboard__device-pill[data-open='true'],
.setup-page.webgl-cockpit-glass-active .flow-dashboard__tile[data-open='true'],
.setup-page.webgl-cockpit-glass-active .flow-dashboard__ghost[data-open='true'] {
  border-color: rgba(45,140,255,.38);
  background:
    linear-gradient(180deg, rgba(255,255,255,.32), rgba(255,255,255,.14)),
    rgba(45,140,255,.16);
  box-shadow:
    inset 0 1px 0 rgba(255,255,255,.7),
    inset 0 -1px rgba(45,83,120,.08),
    0 8px 20px rgba(45,140,255,.14);
}
@keyframes cockpitGlassDrift {
  0% { background-position: 8% 48%, 50% 50%; }
  100% { background-position: 92% 52%, 50% 50%; }
}
.flow-dashboard__now,
.flow-dashboard__tile,
.flow-dashboard__actions { min-height: 40px; }
.flow-dashboard__now {
  display: flex;
  align-items: center;
  gap: 7px;
  min-width: 0;
  padding: 5px 8px;
  border-radius: 16px;
  border: 1px solid rgba(255,255,255,.28);
  background: linear-gradient(135deg, rgba(52,199,154,.1), rgba(45,140,255,.07)), rgba(255,255,255,.28);
}
.flow-dashboard__pulse {
  width: 12px;
  height: 12px;
  border-radius: 999px;
  background: #34c79a;
  box-shadow: 0 0 0 4px rgba(52,199,154,.12), 0 0 18px rgba(52,199,154,.42);
  flex: 0 0 auto;
}
.flow-dashboard[data-tone='idle'] .flow-dashboard__pulse { background: #9aa8ad; box-shadow: 0 0 0 4px rgba(154,168,173,.12); }
.flow-dashboard[data-tone='play'] .flow-dashboard__pulse { background: #ffb24b; box-shadow: 0 0 0 4px rgba(255,178,75,.16), 0 0 18px rgba(255,178,75,.44); }
.flow-dashboard[data-tone='auto'] .flow-dashboard__pulse { background: #2d8cff; box-shadow: 0 0 0 4px rgba(45,140,255,.14), 0 0 18px rgba(45,140,255,.4); }
.flow-dashboard[data-tone='bridge'],
.flow-dashboard[data-tone='warn'] {
  background:
    linear-gradient(115deg, rgba(255,247,226,.78), rgba(255,255,255,.5) 48%, rgba(237,246,255,.56)),
    rgba(255,255,255,.62);
}
.flow-dashboard[data-tone='bridge'] .flow-dashboard__pulse,
.flow-dashboard[data-tone='warn'] .flow-dashboard__pulse { background: #e6a13a; box-shadow: 0 0 0 4px rgba(230,161,58,.16), 0 0 18px rgba(230,161,58,.42); }
.flow-dashboard__copy {
  display: flex;
  flex-direction: column;
  gap: 2px;
  min-width: 0;
}
.flow-dashboard__copy strong {
  color: var(--ink);
  font-size: 13px;
  font-weight: var(--fw-title);
  letter-spacing: .08em;
  text-transform: uppercase;
  line-height: 1.05;
  white-space: nowrap;
  overflow: hidden;
  text-overflow: ellipsis;
}
.flow-dashboard__copy em {
  color: var(--muted);
  font-size: 11px;
  font-style: normal;
  line-height: 1.05;
  white-space: nowrap;
  overflow: hidden;
  text-overflow: ellipsis;
}
.flow-dashboard__tile {
  position: relative;
  display: flex;
  flex-direction: column;
  justify-content: center;
  gap: 2px;
  min-width: 0;
  min-height: 40px;
  padding: 5px 8px;
  border-radius: 16px;
  border: 1px solid rgba(255,255,255,.24);
  background: rgba(255,255,255,.28);
  color: var(--ink);
  text-align: left;
  font: inherit;
  line-height: 1.05;
  cursor: pointer;
  box-shadow: inset 0 1px 0 rgba(255,255,255,.42);
}
.flow-dashboard__tile--sensor {
  padding-right: 44px;
}
.flow-dashboard__tile:hover,
.flow-dashboard__ghost:hover,
.flow-dashboard__stop:hover:not(:disabled) {
  transform: translateY(-1px);
}
.flow-dashboard__tile span {
  color: var(--accent);
  font-size: 10px;
  font-weight: var(--fw-title);
  letter-spacing: .14em;
  line-height: 1;
  text-transform: uppercase;
}
.flow-dashboard__tile strong {
  min-width: 0;
  color: var(--ink);
  font-size: 12px;
  font-weight: var(--fw-title);
  line-height: 1.05;
  white-space: nowrap;
  overflow: hidden;
  text-overflow: ellipsis;
  font-variant-numeric: tabular-nums;
}
.flow-dashboard__tile em {
  min-width: 0;
  color: var(--muted);
  font-size: 11px;
  font-style: normal;
  line-height: 1.05;
  white-space: nowrap;
  overflow: hidden;
  text-overflow: ellipsis;
  font-variant-numeric: tabular-nums;
}
.flow-dashboard__tile[data-tone='ok'] { background: rgba(52,199,154,.1); border-color: rgba(52,199,154,.2); }
.flow-dashboard__tile[data-tone='warn'] { background: rgba(230,161,58,.12); border-color: rgba(230,161,58,.22); }
.flow-dashboard__tile[data-tone='danger'] { background: rgba(220,90,96,.13); border-color: rgba(220,90,96,.25); }
.flow-dashboard__tile[data-tone='idle'] { background: rgba(255,255,255,.24); color: #667b82; }
.flow-dashboard__bar {
  display: grid;
  grid-template-rows: 3px 3px;
  gap: 2px;
  margin-top: 2px;
  width: 100%;
}
.flow-dashboard__bar b {
  display: block;
  min-width: 2px;
  height: 3px;
  max-width: 100%;
  border-radius: 999px;
  background: linear-gradient(90deg, #34c79a, #2d8cff);
  transition: width .22s ease;
}
.flow-dashboard__bar b:nth-child(2) { background: linear-gradient(90deg, #b06ad6, #7c5cff); }
.flow-dashboard__sensor-mini {
  position: absolute;
  top: 4px;
  right: 8px;
  bottom: 4px;
  display: flex;
  align-items: stretch;
  gap: 4px;
  min-height: 0;
  margin: 0;
  opacity: .92;
}
.flow-dashboard__sensor-mini i {
  position: relative;
  display: block;
  width: 12px;
  height: 100%;
  min-height: 28px;
  border: 1px solid rgba(31,77,122,.28);
  border-radius: 5px;
  background: rgba(255,255,255,.48);
  box-shadow: inset 0 0 0 1px rgba(255,255,255,.52);
  overflow: hidden;
}
.flow-dashboard__sensor-mini i::before {
  content: '';
  position: absolute;
  left: 3px;
  top: 2px;
  width: 4px;
  height: 3px;
  border-radius: 999px;
  background: rgba(31,77,122,.42);
}
.flow-dashboard__sensor-mini b {
  position: absolute;
  left: 1px;
  right: 1px;
  bottom: 1px;
  min-height: 2px;
  border-radius: 3px;
  background: linear-gradient(180deg, #6ff4c8, #1dbd8f);
  transition: height .18s linear, background .18s ease;
}
.flow-dashboard__sensor-mini i[data-tone='warn'] b { background: linear-gradient(180deg, #ffd477, #e6a13a); }
.flow-dashboard__sensor-mini i[data-tone='danger'] b { background: linear-gradient(180deg, #ff7d86, #c8324b); }
.flow-dashboard__sensor-mini i[data-tone='idle'] b { background: #94a5aa; opacity: .42; }
.flow-dashboard__actions {
  display: flex;
  align-items: center;
  justify-content: flex-end;
  gap: 5px;
  min-width: 0;
  padding-left: 0;
}
.flow-dashboard__ghost,
.flow-dashboard__stop {
  min-height: 28px;
  border-radius: 999px;
  border: 1px solid rgba(120,140,160,.16);
  background: rgba(255,255,255,.32);
  color: #1f4d7a;
  padding: 0 8px;
  font: inherit;
  font-size: 11px;
  cursor: pointer;
  white-space: nowrap;
  transition: transform .18s ease, background .18s ease, border-color .18s ease;
}
.flow-dashboard__stop {
  color: #9b2a2a;
  background: rgba(220,90,96,.12);
  border-color: rgba(220,90,96,.24);
}
.flow-dashboard__stop:disabled {
  opacity: .62;
  cursor: wait;
}
.setup-page[data-external-theme='dark'] .flow-dashboard {
  border-color: rgba(202,255,246,.16);
  background:
    radial-gradient(120% 180% at 12% -40%, rgba(202,255,246,.24), rgba(202,255,246,.04) 44%, transparent 68%),
    linear-gradient(115deg, rgba(8,33,39,.82), rgba(7,28,36,.68) 48%, rgba(11,46,58,.76)),
    rgba(8,24,30,.72);
  box-shadow:
    0 22px 46px rgba(0,0,0,.36),
    inset 0 1px 0 rgba(226,255,250,.18),
    inset 0 -1px rgba(0,0,0,.24),
    inset 0 0 0 1px rgba(202,255,246,.08);
}
.setup-page[data-external-theme='dark'] .flow-dashboard::before {
  background:
    radial-gradient(52% 110% at 22% -28%, rgba(202,255,246,.22), transparent 62%),
    linear-gradient(106deg, transparent 0%, rgba(202,255,246,.16) 28%, rgba(202,255,246,.05) 43%, transparent 62%);
  opacity: .88;
}
.setup-page[data-external-theme='dark'] .flow-dashboard::after {
  box-shadow:
    inset 0 0 0 1px rgba(202,255,246,.12),
    inset 0 12px 20px rgba(202,255,246,.06),
    inset 0 -18px 22px rgba(0,0,0,.16);
}
.setup-page[data-external-theme='dark'] .flow-dashboard__glass-band {
  background:
    linear-gradient(108deg, rgba(8,30,52,0) 0%, rgba(160,242,236,.34) 24%, rgba(78,176,250,.22) 46%, rgba(230,170,90,.16) 63%, rgba(8,30,52,0) 100%),
    radial-gradient(58% 74% at 50% 118%, rgba(20,68,146,.28), transparent 72%);
  opacity: .72;
}
.setup-page[data-external-theme='dark'] .flow-dashboard__glass-specular {
  background:
    radial-gradient(80% 28% at 50% -10%, rgba(232,255,251,.5) 0%, rgba(178,238,230,.16) 34%, transparent 66%),
    radial-gradient(30% 18% at 20% 0%, rgba(198,244,236,.26), transparent 70%),
    linear-gradient(180deg, rgba(202,255,246,.1), transparent 42%);
  opacity: .72;
}
.setup-page[data-external-theme='dark'] .flow-dashboard__glass-rim {
  background: linear-gradient(145deg, rgba(232,255,251,.58) 0%, rgba(120,216,206,.38) 22%, rgba(98,158,212,.2) 50%, rgba(186,212,232,.32) 76%, rgba(240,255,253,.54) 100%);
  opacity: .7;
}
.setup-page[data-external-theme='dark'] .flow-dashboard__now,
.setup-page[data-external-theme='dark'] .flow-dashboard__tile,
.setup-page[data-external-theme='dark'] .flow-dashboard__ghost {
  background: rgba(255,255,255,.05);
  border-color: rgba(202,255,246,.1);
  box-shadow: inset 0 1px 0 rgba(202,255,246,.06);
}
.setup-page[data-external-theme='dark'] .flow-dashboard__copy strong,
.setup-page[data-external-theme='dark'] .flow-dashboard__tile strong { color: #f4fffd; }
.setup-page[data-external-theme='dark'] .flow-dashboard__copy em,
.setup-page[data-external-theme='dark'] .flow-dashboard__tile em { color: #a4bac3; }
.setup-page[data-external-theme='dark'] .flow-dashboard__tile span { color: #7cf0d6; }
.setup-page[data-external-theme='dark'] .flow-dashboard__tile[data-tone='ok'] { background: rgba(52,199,154,.12); border-color: rgba(52,199,154,.22); }
.setup-page[data-external-theme='dark'] .flow-dashboard__tile[data-tone='warn'] { background: rgba(230,161,58,.15); border-color: rgba(230,161,58,.24); }
.setup-page[data-external-theme='dark'] .flow-dashboard__tile[data-tone='danger'] { background: rgba(220,90,96,.15); border-color: rgba(220,90,96,.24); }
.setup-page[data-external-theme='dark'] .flow-dashboard__ghost { color: #cfeee6; }
.setup-page[data-external-theme='dark'] .flow-dashboard__stop { color: #ffb5bf; background: rgba(220,90,96,.15); border-color: rgba(220,90,96,.24); }
.setup-page[data-external-theme='dark'].webgl-cockpit-glass-active .flow-dashboard {
  border-color: rgba(216,255,249,.2);
  background:
    linear-gradient(118deg, rgba(214,255,249,.12), rgba(116,210,226,.04) 48%, rgba(38,77,94,.16)),
    rgba(8,24,30,.26);
  box-shadow:
    0 24px 58px rgba(0,0,0,.42),
    inset 0 1px 0 rgba(232,255,251,.2),
    inset 0 -20px 30px rgba(0,0,0,.24),
    inset 0 0 0 1px rgba(202,255,246,.08);
  backdrop-filter: blur(18px) saturate(1.76) contrast(1.08) brightness(1.04);
  -webkit-backdrop-filter: blur(18px) saturate(1.76) contrast(1.08) brightness(1.04);
}
.setup-page[data-external-theme='dark'].webgl-cockpit-glass-active .flow-dashboard::after {
  box-shadow:
    inset 0 0 0 1px rgba(232,255,251,.16),
    inset 0 14px 24px rgba(202,255,246,.08),
    inset 0 -22px 28px rgba(0,0,0,.22);
}
.setup-page[data-external-theme='dark'].webgl-cockpit-glass-active .flow-dashboard__glass-band {
  opacity: .64;
}
.setup-page[data-external-theme='dark'].webgl-cockpit-glass-active .flow-dashboard__glass-specular {
  background:
    radial-gradient(54% 160% at var(--cockpit-light-x) var(--cockpit-light-y), rgba(232,255,251,.56) 0%, rgba(166,238,230,.18) 30%, transparent 60%),
    radial-gradient(80% 28% at 50% -10%, rgba(232,255,251,.44) 0%, rgba(178,238,230,.14) 34%, transparent 66%),
    radial-gradient(30% 18% at 20% 0%, rgba(198,244,236,.22), transparent 70%),
    linear-gradient(180deg, rgba(202,255,246,.08), transparent 42%);
}
.setup-page[data-external-theme='dark'].webgl-cockpit-glass-active .flow-dashboard__now,
.setup-page[data-external-theme='dark'].webgl-cockpit-glass-active .flow-dashboard__tile,
.setup-page[data-external-theme='dark'].webgl-cockpit-glass-active .flow-dashboard__ghost,
.setup-page[data-external-theme='dark'].webgl-cockpit-glass-active .flow-dashboard__device-pill {
  border-color: rgba(202,255,246,.12);
  background: linear-gradient(180deg, rgba(255,255,255,.075), rgba(255,255,255,.035));
  box-shadow:
    inset 0 1px 0 rgba(202,255,246,.1),
    inset 0 -1px rgba(0,0,0,.18),
    0 5px 14px rgba(0,0,0,.14);
}
.setup-page[data-external-theme='dark'].webgl-cockpit-glass-active .flow-dashboard__tile[data-tone='ok'],
.setup-page[data-external-theme='dark'].webgl-cockpit-glass-active .flow-dashboard__device-pill[data-tone='ok'] {
  background:
    linear-gradient(180deg, rgba(255,255,255,.075), rgba(255,255,255,.035)),
    rgba(52,199,154,.12);
  border-color: rgba(52,199,154,.24);
}
.setup-page[data-external-theme='dark'].webgl-cockpit-glass-active .flow-dashboard__tile[data-tone='warn'],
.setup-page[data-external-theme='dark'].webgl-cockpit-glass-active .flow-dashboard__device-pill[data-tone='warn'] {
  background:
    linear-gradient(180deg, rgba(255,255,255,.075), rgba(255,255,255,.035)),
    rgba(230,161,58,.14);
  border-color: rgba(230,161,58,.25);
}
.setup-page[data-external-theme='dark'].webgl-cockpit-glass-active .flow-dashboard__tile[data-tone='danger'] {
  background:
    linear-gradient(180deg, rgba(255,255,255,.075), rgba(255,255,255,.035)),
    rgba(220,90,96,.14);
  border-color: rgba(220,90,96,.26);
}
.setup-page[data-external-theme='dark'].webgl-cockpit-glass-active .flow-dashboard__device-pill[data-open='true'],
.setup-page[data-external-theme='dark'].webgl-cockpit-glass-active .flow-dashboard__tile[data-open='true'],
.setup-page[data-external-theme='dark'].webgl-cockpit-glass-active .flow-dashboard__ghost[data-open='true'] {
  border-color: rgba(88,176,255,.28);
  background:
    linear-gradient(180deg, rgba(255,255,255,.08), rgba(255,255,255,.035)),
    rgba(45,140,255,.14);
  box-shadow:
    inset 0 1px 0 rgba(202,255,246,.1),
    inset 0 -1px rgba(0,0,0,.18),
    0 8px 20px rgba(45,140,255,.12);
}
@media (max-width: 1100px) {
  .flow-dashboard {
    grid-template-columns: minmax(154px, .9fr) minmax(96px, .44fr) minmax(172px, .72fr) minmax(96px, .42fr) minmax(112px, auto);
  }
  .flow-dashboard__copy em,
  .flow-dashboard__tile em { display: none; }
}
@media (max-width: 720px) {
  .flow-dashboard {
    top: 8px !important;
    margin-left: -4px;
    margin-right: -4px;
    border-radius: 16px;
    grid-template-columns: minmax(0, 1fr) repeat(3, minmax(68px, .42fr));
  }
  .flow-dashboard__copy em,
  .flow-dashboard__tile em,
  .flow-dashboard__device-pill { display: none; }
  .flow-dashboard__tile { padding-inline: 7px; }
  .flow-dashboard__tile--sensor { padding-right: 30px; }
  .flow-dashboard__sensor-mini { right: 6px; gap: 2px; }
  .flow-dashboard__sensor-mini i { width: 9px; min-height: 24px; }
  .flow-dashboard__actions { justify-content: stretch; }
  .flow-dashboard__ghost,
  .flow-dashboard__stop { flex: 1 1 0; padding-inline: 6px; }
}

.theme-toggle {
  min-width: 82px;
}

.console-header__eyebrow,
.console-card__eyebrow,
.console-hero__kicker {
  color: var(--muted);
  font-size: var(--t-eyebrow);
  font-weight: var(--fw-eyebrow);
  letter-spacing: .12em;
}

.console-header h1 {
  margin: 2px 0 0;
  font-size: var(--t-page);
  line-height: var(--lh-tight);
  font-weight: var(--fw-display);
  letter-spacing: -.01em;
}

.console-header__actions,
.console-actions,
.checks-row {
  gap: var(--s-2);
  flex-wrap: wrap;
}

.setup-page :deep(.el-button) {
  min-height: 34px;
  border-color: rgba(255, 255, 255, 0.5);
  background: rgba(255, 255, 255, 0.44);
  color: #294954;
  backdrop-filter: blur(16px) saturate(1.3);
  -webkit-backdrop-filter: blur(16px) saturate(1.3);
  box-shadow: inset 0 1px 0 rgba(255,255,255,.35), inset 0 -1px rgba(48, 79, 86, .07), 0 5px 14px rgba(39,68,75,.08);
}

.setup-page :deep(.el-button:hover) {
  border-color: rgba(255, 255, 255, 0.92);
  background: rgba(255, 255, 255, 0.7);
  color: #05766e;
}

.setup-page :deep(.el-button--primary) {
  border-color: rgba(255,255,255,.42);
  background: linear-gradient(135deg, rgba(12, 136, 120, .94), rgba(7, 103, 98, .88));
  color: #fff;
  box-shadow: 0 10px 18px rgba(8, 105, 99, 0.26), inset 0 1px 0 rgba(255,255,255,.32), inset 0 -1px rgba(3,59,55,.15);
}

.setup-page :deep(.el-button--primary:hover) {
  border-color: rgba(255,255,255,.68);
  background: linear-gradient(135deg, rgba(15, 150, 131, .98), rgba(6, 105, 99, .94));
  color: #fff;
}

.page-alert { margin-bottom: 12px; }
.page-alert :deep(.el-alert) { border-radius: 6px; }

.console-hero {
  --glass-light-x: 28%;
  --glass-light-y: 12%;
  --glass-light-opacity: .28;
  display: grid;
  grid-template-columns: 1fr;
  grid-template-rows: auto auto;
  position: relative;
  border: 1px solid rgba(255, 255, 255, 0.88);
  background: rgba(255, 255, 255, 0.5);
  backdrop-filter: blur(28px) saturate(1.45) contrast(1.03) brightness(1.05);
  -webkit-backdrop-filter: blur(28px) saturate(1.45) contrast(1.03) brightness(1.05);
  color: var(--ink);
  border-radius: 22px;
  overflow: hidden;
  min-width: 0;
  max-width: 100%;
  box-shadow: 0 24px 52px rgba(45, 69, 84, 0.14), inset 0 0 0 1px rgba(255, 255, 255, .22), inset 0 1px 0 rgba(255, 255, 255, .35), inset 0 -1px rgba(89, 121, 132, .12);
}

.console-hero::before {
  content: '';
  position: absolute;
  inset: 0;
  pointer-events: none;
  background:radial-gradient(260px circle at var(--glass-light-x) var(--glass-light-y), rgba(255,255,255,.52), rgba(184,240,235,.2) 28%, transparent 68%);
  opacity:var(--glass-light-opacity);
  mix-blend-mode:screen;
  transition:opacity .18s ease;
  z-index:1;
}

/* Liquid Glass hero — three thin layers on top of the
   colored halo. .hero-band is the slow-moving colored band
   (refracted light), .hero-specular is the top edge highlight,
   .hero-rim is the rim line that traces the glass edge. */
.hero-band {
  position:absolute;
  inset:0;
  z-index:0;
  pointer-events:none;
  border-radius:24px;
  background:
    linear-gradient(108deg,
      rgba(255,255,255,0) 0%,
      rgba(255,255,255,.42) 28%,
      rgba(168,206,244,.22) 46%,
      rgba(76,134,206,.18) 58%,
      rgba(255,255,255,.36) 78%,
      rgba(255,255,255,0) 100%),
    radial-gradient(48% 70% at 50% 118%, rgba(36,82,148,.32), transparent 72%);
  mix-blend-mode:screen;
  opacity:.74;
  filter:blur(.5px);
}
:deep(.console-hero > canvas) {
  left: 0 !important;
  top: 0 !important;
  width: 100% !important;
  height: 100% !important;
  max-width: 100% !important;
}
.hero-specular {
  position:absolute;
  inset:0;
  z-index:3;
  pointer-events:none;
  border-radius:inherit;
  background:
    radial-gradient(72% 14% at 50% -6%, rgba(255,255,255,.86) 0%, rgba(255,255,255,.32) 26%, rgba(255,255,255,0) 58%),
    radial-gradient(28% 12% at 26% 0%, rgba(255,255,255,.42), rgba(255,255,255,0) 62%);
  mix-blend-mode:screen;
  opacity:.9;
}
.hero-rim {
  position:absolute;
  inset:0;
  z-index:4;
  pointer-events:none;
  border-radius:inherit;
  padding: 1px;
  background:linear-gradient(145deg,
    rgba(255,255,255,.78) 0%,
    rgba(196,224,246,.46) 22%,
    rgba(166,196,228,.18) 50%,
    rgba(206,226,244,.38) 76%,
    rgba(255,255,255,.74) 100%);
  -webkit-mask:linear-gradient(#000 0 0) content-box, linear-gradient(#000 0 0);
  -webkit-mask-composite:xor;
          mask-composite:exclude;
  opacity:.42;
}

.console-hero > .console-hero__guide { position:relative; z-index:2; }

.console-hero :deep(.el-tag) { background: rgba(255,255,255,.52); border-color: rgba(255,255,255,.9); backdrop-filter:blur(12px); }

/* Two-column hero host — guide on the left, 2x2 metrics on the right,
   matching the Liquid Glass demo's visual rhythm. */
.hero-host {
  position: relative;
  z-index: 2;
  display: grid;
  grid-template-columns: 1.2fr .8fr;
  gap: var(--s-5);
  padding: var(--s-6);
  border-bottom: 1px solid rgba(255,255,255,.5);
  min-width: 0;
  max-width: 100%;
}
.console-hero[data-compact='true'] {
  border-radius: 18px;
}
.console-hero[data-compact='true'] .hero-host {
  display: block;
  padding: var(--s-4) var(--s-5);
  border-bottom: 0;
}
.hero-compact {
  display: grid;
  grid-template-columns: minmax(0, 1fr) minmax(0, auto) auto;
  align-items: center;
  gap: var(--s-4);
  min-width: 0;
  max-width: 100%;
}
.hero-compact__copy {
  min-width: 0;
}
.hero-compact__copy h2 {
  margin: 1px 0 0;
  font-size: var(--t-title);
  line-height: var(--lh-snug);
  color: var(--ink);
}
.hero-compact__copy p {
  margin: 4px 0 0;
  max-width: 760px;
  color: var(--muted);
  font-size: var(--t-caption);
  line-height: var(--lh-body);
}
.hero-compact__chips {
  display: flex;
  flex-wrap: wrap;
  justify-content: flex-end;
  gap: 8px;
  min-width: 0;
}
.hero-compact__chip {
  display: inline-flex;
  align-items: center;
  min-height: 28px;
  padding: 0 10px;
  border-radius: 999px;
  border: 1px solid rgba(120,140,160,.16);
  background: rgba(255,255,255,.48);
  color: #456273;
  font-size: 11px;
  font-variant-numeric: tabular-nums;
  white-space: nowrap;
}
.hero-compact__chip[data-state='ok'] {
  border-color: rgba(52,199,154,.24);
  background: rgba(52,199,154,.14);
  color: #0b6b53;
}
.hero-compact__chip[data-state='warn'] {
  border-color: rgba(230,161,58,.24);
  background: rgba(230,161,58,.13);
  color: #8a5a18;
}
.hero-compact__chip[data-state='info'] {
  border-color: rgba(120,158,200,.22);
  background: rgba(120,158,200,.13);
  color: #1f4d7a;
}
.hero-compact--loading .hero-compact__chip::before {
  content: '';
  width: 6px;
  height: 6px;
  margin-right: 6px;
  border-radius: 50%;
  background: currentColor;
  opacity: .55;
  animation: sensorbeat 1.25s ease-in-out infinite;
}
.hero-actions--compact {
  justify-content: flex-end;
  margin-top: 0;
  flex-wrap: wrap;
  min-width: 0;
}
.hero-guide { display: flex; flex-direction: column; gap: var(--s-2); padding: var(--s-1) var(--s-2) var(--s-1) 0; }
.hero-guide__kicker { color:#52777a; font-size: var(--t-eyebrow); font-weight: var(--fw-eyebrow); letter-spacing:.12em; text-transform:uppercase; }
.hero-guide h2 {
  margin: 0;
  font-size: var(--t-display);
  line-height: var(--lh-snug);
  font-weight: var(--fw-display);
  letter-spacing: -.005em;
  color: var(--ink);
}
.hero-tag {
  display: inline-block;
  margin-left: var(--s-2);
  padding: var(--s-1) var(--s-2);
  border-radius: 999px;
  font-size: var(--t-eyebrow);
  font-weight: var(--fw-eyebrow);
  background: rgba(120,225,155,.22);
  color: #0c5a3a;
  border: 1px solid rgba(120,225,155,.34);
  vertical-align: middle;
  letter-spacing: .12em;
}
.hero-guide p { margin: var(--s-1) 0 var(--s-1); color: #516b77; font-size: var(--t-body-sm); line-height: var(--lh-body); max-width: 460px; }
.hero-actions { display: flex; gap: var(--s-2); flex-wrap: wrap; margin-top: var(--s-2); }

/* 2x2 metrics grid, separated by hairlines, the way the demo does it. */
.hero-metrics {
  display: grid;
  grid-template-columns: 1fr 1fr;
  border-left: 1px solid rgba(120,140,160,.22);
  align-self: stretch;
}
.metric-tile {
  padding: var(--s-4);
  border-bottom: 1px solid rgba(120,140,160,.22);
  border-right: 1px solid rgba(120,140,160,.22);
  display: flex;
  flex-direction: column;
  gap: var(--s-2);
  min-width: 0;
  min-height: 116px;
  transition: background .18s ease;
}
.metric-tile__head {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: var(--s-2);
}
.metric-tile__label { font-size: var(--t-eyebrow); font-weight: var(--fw-title); letter-spacing: .04em; color: #617983; text-transform: uppercase; }
.metric-tile__status {
  font-size: 10px;
  font-weight: 600;
  letter-spacing: .02em;
  padding: 2px 8px;
  border-radius: 999px;
  background: rgba(155, 177, 183, .18);
  color: #5e7580;
  white-space: nowrap;
  flex-shrink: 0;
}
.metric-tile:hover { background: rgba(255,255,255,.18); }
.setup-page[data-external-theme='dark'] .metric-tile:hover { background: rgba(255,255,255,.04); }
.metric-tile:nth-child(2n) { border-right: 0; }
.metric-tile:nth-last-child(-n+2) { border-bottom: 0; }

.metric-tile strong { font-size: var(--t-title); font-weight: var(--fw-display); color: var(--ink); line-height: var(--lh-tight); }
.metric-tile em { font-style: normal; font-size: var(--t-eyebrow); line-height: var(--lh-body); color: #7d939a; }
.metric-tile[data-state='ok'] .metric-tile__label { color: #0c6a52; }
.metric-tile[data-state='warn'] .metric-tile__label { color: #8a5a18; }
.metric-tile[data-state='ok'] strong { color: #0b6b53; }
.metric-tile[data-state='warn'] strong { color: #8a5a18; }
.metric-tile[data-state='ok'] .metric-tile__status { background: rgba(52, 199, 154, .18); color: #0b6b53; }
.metric-tile[data-state='warn'] .metric-tile__status { background: rgba(230, 161, 58, .18); color: #8a5a18; }


/* Hero-bottom stepper: a single thin progress ribbon across the full
   width of the panel. */
.hero-stepper {
  grid-column: 1 / -1;
  list-style: none;
  margin: 0;
  padding: var(--s-4) var(--s-6) var(--s-5);
  display: grid;
  grid-template-columns: repeat(5, minmax(0, 1fr));
  gap: var(--s-2);
  position: relative;
  border-top: 1px solid rgba(255,255,255,.55);
  background: linear-gradient(180deg, rgba(255,255,255,.18), rgba(255,255,255,.06) 60%, rgba(255,255,255,0));
  backdrop-filter: blur(8px) saturate(1.15);
  -webkit-backdrop-filter: blur(8px) saturate(1.15);
}
.hero-stepper__item {
  position: relative;
  display: flex;
  flex-direction: column;
  align-items: center;
  gap: var(--s-2);
  font-size: var(--t-caption);
  color: var(--muted);
  text-align: center;
  min-width: 0;
}
.hero-stepper__dot {
  position: relative;
  z-index: 1;
  width: 22px;
  height: 22px;
  border-radius: 50%;
  display: inline-flex;
  align-items: center;
  justify-content: center;
  background: rgba(255,255,255,.55);
  border: 1px solid rgba(255,255,255,.85);
  box-shadow: inset 0 1px rgba(255,255,255,.9), 0 1px 4px rgba(45,69,84,.08);
  color: #1c8a7e;
  transition: background .25s ease, border-color .25s ease, transform .25s ease, box-shadow .25s ease;
}
.hero-stepper__item[data-state='done'] .hero-stepper__dot {
  background: linear-gradient(150deg, rgba(15,150,131,.95), rgba(7,103,98,.9));
  border-color: rgba(255,255,255,.65);
  color: #fff;
  box-shadow: 0 4px 10px rgba(8,105,99,.22), inset 0 1px rgba(255,255,255,.4);
}
.hero-stepper__item[data-state='active'] .hero-stepper__dot {
  background: linear-gradient(150deg, #fff, #e9f5f3);
  border-color: rgba(15,150,131,.85);
  transform: scale(1.15);
  box-shadow: 0 0 0 3px rgba(15,150,131,.18), 0 6px 14px rgba(8,105,99,.22), inset 0 1px rgba(255,255,255,.95);
}
.hero-stepper__item[data-state='active'] { color: var(--ink); font-weight: var(--fw-title); }
.hero-stepper__item[data-state='pending'] .hero-stepper__dot { color: #9bb1b7; }
.hero-stepper__label { letter-spacing: .12em; white-space: nowrap; overflow: hidden; text-overflow: ellipsis; max-width: 100%; }
.hero-stepper__hint {
  display: block;
  margin-top: 2px;
  font-size: var(--t-caption);
  letter-spacing: .04em;
  color: var(--muted);
  white-space: nowrap;
  overflow: hidden;
  text-overflow: ellipsis;
  max-width: 100%;
}
.hero-stepper__rail {
  position: absolute;
  top: 25px; /* dot center */
  left: calc(50% + 14px);
  right: calc(-50% + 14px);
  height: 1.5px;
  background: linear-gradient(90deg, rgba(15,150,131,.5), rgba(15,150,131,.18));
  z-index: 0;
}
.hero-stepper__item[data-state='pending'] + .hero-stepper__item .hero-stepper__rail,
.hero-stepper__item:not([data-state='done']) .hero-stepper__rail { background: linear-gradient(90deg, rgba(107,133,140,.3), rgba(107,133,140,.12)); }
.hero-stepper__item:last-child .hero-stepper__rail { display: none; }


.console-grid {
  display:grid;
  grid-template-columns: minmax(0, 1fr) minmax(0, 1fr);
  align-items:stretch;
  gap: var(--s-5);
  margin-top: var(--s-5);
}
/* chat-first layout: 顶部是 chat 大卡（跨两列），下面是 bridge 紧凑小卡。设备状态条已合并进 chat 卡。 */
.console-grid--chat-first {
  grid-template-areas:
    "chat chat"
    "bridge bridge";
  grid-template-rows: minmax(560px, auto) auto;
  row-gap: var(--s-4);
}
.console-grid--chat-first > .console-card--chat { grid-area: chat; }
.console-grid--chat-first > .console-card--bridge { grid-area: bridge; }
.setup-provision {
  position:relative;
  z-index:1;
  margin-top: var(--s-4);
  padding: var(--s-5);
  border:1px solid rgba(255,255,255,.52);
  border-radius:20px;
  background:rgba(255,255,255,.52);
  backdrop-filter:blur(24px) saturate(1.4);
  -webkit-backdrop-filter:blur(24px) saturate(1.4);
  box-shadow:0 18px 42px rgba(42,68,76,.1), inset 0 0 0 1px rgba(255,255,255,.2), inset 0 1px 0 rgba(255,255,255,.38);
}
.console-card { border:1px solid var(--line); border-radius:18px; background:var(--paper); backdrop-filter:blur(22px) saturate(1.28) contrast(1.03); -webkit-backdrop-filter:blur(22px) saturate(1.28) contrast(1.03); padding: var(--s-6); box-shadow:0 16px 34px rgba(52, 79, 88, .1), inset 0 0 0 1px rgba(255,255,255,.2), inset 0 1px 0 rgba(255,255,255,.4), inset 0 -1px rgba(73,109,116,.1); transition: transform .25s ease, box-shadow .25s ease; }
.console-card:hover { transform: translateY(-1px); box-shadow:0 22px 42px rgba(52, 79, 88, .14), inset 0 0 0 1px rgba(255,255,255,.24), inset 0 1px 0 rgba(255,255,255,.45), inset 0 -1px rgba(73,109,116,.1); }
.console-card__head { display:flex; justify-content:space-between; gap: var(--s-4); align-items:flex-start; min-width:0; }
.console-card__head > div:first-child { min-width:0; }
.console-card__head .head-actions { display:flex; align-items:center; justify-content:flex-end; gap: var(--s-2); flex: 0 1 auto; min-width:0; flex-wrap:wrap; }
.console-card__head .head-actions :deep(.el-button) { padding: 4px 10px; min-width:0; }
.console-card__head .head-actions :deep(.el-button .el-icon) { margin-right: 4px; font-size: 14px; }
.tavern-entry-button {
  position: relative;
  display: grid;
  align-content: center;
  justify-items: start;
  gap: 2px;
  min-width: 128px;
  min-height: 58px;
  padding: 10px 16px 11px;
  border: 1px solid rgba(255, 190, 96, .62);
  border-radius: 18px;
  color: #fff7e7;
  background:
    radial-gradient(90% 120% at 18% 8%, rgba(255,255,255,.52), transparent 42%),
    linear-gradient(135deg, #ffb24b 0%, #f07843 48%, #c94b38 100%);
  box-shadow:
    0 14px 32px rgba(230, 119, 58, .28),
    0 0 0 1px rgba(255,255,255,.18) inset,
    0 1px 0 rgba(255,255,255,.52) inset;
  font: inherit;
  cursor: pointer;
  overflow: hidden;
  transition: transform .18s ease, box-shadow .18s ease, filter .18s ease;
}
.tavern-entry-button::after {
  content: '';
  position: absolute;
  inset: -45% -30% auto auto;
  width: 88px;
  height: 88px;
  border-radius: 50%;
  background: rgba(255,255,255,.26);
  filter: blur(10px);
}
.tavern-entry-button small,
.tavern-entry-button span {
  position: relative;
  z-index: 1;
}
.tavern-entry-button small {
  font-size: 9px;
  font-weight: var(--fw-title);
  letter-spacing: .18em;
  opacity: .82;
}
.tavern-entry-button span {
  font-size: 16px;
  line-height: 1.1;
  font-weight: 800;
  letter-spacing: .02em;
}
.tavern-entry-button:hover {
  transform: translateY(-2px);
  filter: saturate(1.06);
  box-shadow:
    0 18px 38px rgba(230, 119, 58, .34),
    0 0 0 1px rgba(255,255,255,.22) inset,
    0 1px 0 rgba(255,255,255,.58) inset;
}
.tavern-entry-button:active {
  transform: translateY(0);
}

.console-card h2 {
  margin:2px 0 0;
  font-size: var(--t-title);
  line-height: var(--lh-snug);
  font-weight: var(--fw-title);
  letter-spacing:-.01em;
  color:var(--ink);
}
.console-card h3 {
  margin:3px 0 0;
  font-size: var(--t-title-sm);
  line-height: var(--lh-snug);
  font-weight: var(--fw-title);
  color:var(--ink);
}
.console-card__eyebrow { color:var(--accent); }

/* Chat card — primary interactive surface, full-width on top.
   The chat takes the full first row so the conversational companion
   is the visual anchor of the page; the device + bridge cards below
   are compact "status" cards next to each other. */
.console-card--chat { display: flex; flex-direction: column; gap: var(--s-3); padding: var(--s-5) var(--s-6); }
.console-card--chat .chat-context { margin: 0; color: var(--muted); font-size: var(--t-caption); line-height: var(--lh-body); max-width: 720px; }
.mode-rail {
  display: flex;
  align-items: center;
  justify-content: space-between;
  flex-wrap: wrap;
  gap: var(--s-3);
  padding: 8px 10px;
  border-radius: 999px;
  border: 1px solid rgba(120, 140, 160, .16);
  background:
    linear-gradient(118deg, rgba(52, 199, 154, .1), rgba(255, 255, 255, .34) 48%, rgba(45, 140, 255, .08)),
    rgba(255, 255, 255, .42);
  box-shadow: inset 0 1px 0 rgba(255,255,255,.58), 0 6px 14px rgba(45,69,84,.06);
}
.mode-rail__active {
  display: flex;
  flex-direction: column;
  gap: 2px;
  min-width: 0;
  flex: 1 1 260px;
  padding-left: 4px;
}
.mode-rail__active strong {
  font-size: 11px;
  letter-spacing: .12em;
  text-transform: uppercase;
  color: #17456b;
}
.mode-rail__active em {
  font-style: normal;
  font-size: 11px;
  line-height: 1.3;
  color: #5f7888;
}
.mode-rail__notice {
  display: inline-flex;
  align-items: center;
  flex: 0 1 auto;
  max-width: 100%;
  min-height: 26px;
  padding: 0 10px;
  border-radius: 999px;
  border: 1px solid rgba(230, 161, 58, .24);
  background: rgba(230, 161, 58, .12);
  color: #8a5a18;
  font-size: 11px;
  letter-spacing: .04em;
  white-space: nowrap;
  overflow: hidden;
  text-overflow: ellipsis;
}
.mode-rail__chips {
  display: inline-flex;
  align-items: center;
  gap: 4px;
  flex-shrink: 0;
  padding: 3px;
  border-radius: 999px;
  background: rgba(255,255,255,.42);
  border: 1px solid rgba(120,140,160,.12);
}
.mode-rail__chip {
  display: inline-flex;
  align-items: center;
  min-height: 24px;
  padding: 0 10px;
  border-radius: 999px;
  color: #5f7888;
  font-size: 11px;
  white-space: nowrap;
}
.mode-rail__chip[data-active='true'] {
  background: linear-gradient(135deg, rgba(52,199,154,.22), rgba(45,140,255,.12));
  color: #0b6b53;
  box-shadow: inset 0 1px 0 rgba(255,255,255,.58);
}
.console-card--chat .chat-chips { display: flex; flex-wrap: wrap; align-items: center; gap: var(--s-2); }
.console-card--chat .chat-chips__label { font-size: var(--t-eyebrow); font-weight: var(--fw-title); letter-spacing: .12em; color: var(--accent); margin-right: var(--s-2); text-transform: uppercase; }
.console-card--chat .chat-chips__compact-field { display: flex; align-items: center; gap: var(--s-2); flex: 1 1 360px; min-width: min(100%, 280px); }
.console-card--chat .chat-chips__compact-select { min-width: 0; flex: 1 1 240px; }
.console-card--chat .chat-chips--games,
.console-card--chat .chat-chips--sensors {
  flex-wrap: nowrap;
  overflow-x: auto;
  overflow-y: hidden;
  padding-bottom: 2px;
  scrollbar-width: thin;
}
.console-card--chat .chat-chips--games :deep(.el-button),
.console-card--chat .chat-chips--sensors :deep(.el-button),
.console-card--chat .chat-chips--sensors .device-mode-chip {
  flex: 0 0 auto;
}
.console-card--chat .chat-chips--sensors .chat-chips__compact-field {
  flex: 0 0 min(420px, 54vw);
}
.console-card--chat .chat-chips__compact-select :deep(.el-select__wrapper) {
  min-width: 0;
  min-height: 36px;
  border-radius: 999px;
  background: rgba(255,255,255,.58);
  box-shadow: inset 0 0 0 1px rgba(255,255,255,.64), 0 4px 10px rgba(44,73,80,.06);
}
.console-card--chat .chat-chips__compact-select :deep(.el-select__selected-item) {
  min-width: 0;
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}
.console-card--chat .chat-chips__hint {
  display: inline-flex;
  align-items: center;
  flex: 0 1 320px;
  min-width: 180px;
  max-width: 320px;
  min-height: 32px;
  padding: 0 10px;
  border-radius: 999px;
  border: 1px solid rgba(120, 140, 160, .16);
  background: rgba(255,255,255,.42);
  color: #456273;
  font-size: 11px;
  line-height: 1.35;
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}
.console-card--chat .chat-thread {
  flex: 0 0 auto;
  min-height: clamp(240px, 30vh, 380px);
  max-height: none;
  overflow: visible;
  border: 1px solid rgba(120, 140, 160, .22);
  background: rgba(255, 255, 255, .42);
  border-radius: 14px;
  padding: var(--s-4);
  display: flex;
  flex-direction: column;
  gap: var(--s-2);
  backdrop-filter: blur(12px) saturate(1.18);
  -webkit-backdrop-filter: blur(12px) saturate(1.18);
}
.setup-page[data-external-theme='dark'] .console-card--chat .chat-thread { background: rgba(8, 24, 30, .42); border-color: rgba(202, 255, 246, .18); }
.console-card--chat .chat-empty { color: var(--muted); font-size: var(--t-caption); text-align: center; margin: auto 0; padding: var(--s-4) 0; }
.console-card--chat .chat-bubble { display: flex; flex-direction: column; gap: 2px; min-width: 0; overflow: hidden; padding: 10px 14px; border-radius: 14px; max-width: 78%; line-height: var(--lh-body); }
.console-card--chat .chat-bubble[data-role='user'] { align-self: flex-end; background: linear-gradient(135deg, rgba(8, 123, 117, .22), rgba(34, 96, 164, .18)); color: #17313b; }
.console-card--chat .chat-bubble[data-role='assistant'], .console-card--chat .chat-bubble--pending { align-self: flex-start; background: rgba(255, 255, 255, .58); color: var(--ink); }
.setup-page[data-external-theme='dark'] .console-card--chat .chat-chips__compact-select :deep(.el-select__wrapper) { background: rgba(8,24,30,.56); box-shadow: inset 0 0 0 1px rgba(202,255,246,.16), 0 4px 10px rgba(0,0,0,.18); }
.setup-page[data-external-theme='dark'] .console-card--chat .chat-chips__hint { background: rgba(255,255,255,.05); border-color: rgba(202,255,246,.1); color: #9bb1b7; }
.setup-page[data-external-theme='dark'] .mode-rail { background: linear-gradient(118deg, rgba(52,199,154,.1), rgba(8,24,30,.42) 48%, rgba(45,140,255,.1)), rgba(8,24,30,.42); border-color: rgba(202,255,246,.12); box-shadow: inset 0 1px 0 rgba(202,255,246,.08), 0 8px 18px rgba(0,0,0,.22); }
.setup-page[data-external-theme='dark'] .mode-rail__active strong { color: #dff8ff; }
.setup-page[data-external-theme='dark'] .mode-rail__active em { color: #a4bac3; }
.setup-page[data-external-theme='dark'] .mode-rail__notice { background: rgba(230,161,58,.16); border-color: rgba(230,161,58,.24); color: #ffd18a; }
.setup-page[data-external-theme='dark'] .mode-rail__chips { background: rgba(255,255,255,.04); border-color: rgba(202,255,246,.1); }
.setup-page[data-external-theme='dark'] .mode-rail__chip { color: #a4bac3; }
.setup-page[data-external-theme='dark'] .mode-rail__chip[data-active='true'] { background: linear-gradient(135deg, rgba(52,199,154,.18), rgba(45,140,255,.14)); color: #9ff4bf; box-shadow: inset 0 1px 0 rgba(202,255,246,.08); }
.setup-page[data-external-theme='dark'] .console-card--chat .chat-bubble[data-role='user'] { background: linear-gradient(135deg, rgba(14, 191, 166, .28), rgba(22, 99, 157, .22)); color: #f4fffd; }
.setup-page[data-external-theme='dark'] .console-card--chat .chat-bubble[data-role='assistant'], .setup-page[data-external-theme='dark'] .console-card--chat .chat-bubble--pending { background: rgba(255, 255, 255, .06); color: var(--ink); }
.console-card--chat .chat-bubble__role { font-size: 10px; letter-spacing: .12em; text-transform: uppercase; opacity: .7; }
.console-card--chat .chat-bubble__text { display: block; min-width: 0; max-width: 100%; white-space: pre-wrap; word-break: break-word; font-size: var(--t-body); }
.console-card--chat .chat-bubble__text { overflow-wrap: anywhere; }
.console-card--chat .chat-input-row { display: flex; flex-direction: column; gap: var(--s-2); }
.console-card--chat .chat-input-hint { display: flex; align-items: center; gap: var(--s-2); flex-wrap: wrap; font-size: var(--t-caption); color: var(--muted); padding: 2px 2px 0; }
.console-card--chat .chat-input-hint__label { font-weight: var(--fw-title); letter-spacing: .12em; text-transform: uppercase; color: var(--accent); }
.console-card--chat .chat-input-hint__note { color: var(--muted); font-size: var(--t-caption); }
.console-card--chat .chat-actions { display: flex; justify-content: flex-end; gap: var(--s-2); }

/* Compact mode for the bridge card when chat-first layout is active. */
.console-grid--chat-first .console-card--bridge { padding: var(--s-4) var(--s-5); }

/* 当前真机强度：和 device/ceiling 同一套玻璃卡风；强度越高背景越暖，越过 warn/danger 自动变橙/红。 */
/* 真机输出：一张紧凑卡，震动+电击两通道并排，不再叠两张大卡拉长页面 */
.output-rail { padding: var(--s-2) var(--s-4); border: 1px solid rgba(120, 140, 160, .22); border-radius: 14px; background: linear-gradient(118deg, rgba(120, 218, 208, .1), rgba(255, 255, 255, .34) 50%, rgba(34, 96, 164, .06)), rgba(255, 255, 255, .48); box-shadow: inset 0 0 0 1px rgba(255, 255, 255, .34), 0 6px 16px rgba(45, 69, 84, .08); }
.output-rail__head { display: flex; align-items: center; gap: var(--s-2); margin-bottom: var(--s-1); }
.output-rail .status-dot { width: 8px; height: 8px; border-radius: 50%; flex-shrink: 0; }
.output-rail .status-dot.online { background: #34c79a; box-shadow: 0 0 6px rgba(52, 199, 154, .6); }
.output-rail .status-dot.offline { background: #cc4444; }
.output-rail__title { font-size: var(--t-eyebrow); font-weight: var(--fw-title); color: var(--ink); }
.output-rail__route { font-size: var(--t-caption); letter-spacing: .1em; color: var(--muted); padding: 1px 7px; border-radius: 999px; background: rgba(120, 140, 160, .12); margin-left: auto; }
.output-rail__grid { display: grid; grid-template-columns: 1fr 1fr; gap: var(--s-3); align-items: center; }
.output-ch { display: flex; align-items: center; gap: 6px; min-width: 0; padding: 4px 8px; border-radius: 999px; background: rgba(255, 255, 255, .36); border: 1px solid rgba(120, 140, 160, .16); }
.output-ch__label { font-size: var(--t-caption); color: var(--muted); flex-shrink: 0; width: 26px; }
.output-ch__track { flex: 1; height: 7px; border-radius: 999px; background: rgba(120, 140, 160, .16); overflow: hidden; min-width: 40px; }
.output-ch__fill { display: block; height: 100%; border-radius: 999px; background: linear-gradient(90deg, #34c7a9, #2260a4); transition: width .25s ease, background .25s ease; }
.output-ch__fill[data-tone='warn'] { background: linear-gradient(90deg, #e6a13a, #d97706); }
.output-ch__fill[data-tone='danger'] { background: linear-gradient(90deg, #dc5a60, #b91c1c); }
.output-ch__num { font-variant-numeric: tabular-nums; font-size: var(--t-caption); color: var(--ink); flex-shrink: 0; white-space: nowrap; }
.output-ch__num strong { font-size: var(--t-eyebrow); }
.output-ch--shock .output-ch__fill { background: linear-gradient(90deg, #b06ad6, #7c5cff); }
.output-ch--shock .output-ch__fill[data-tone='warn'] { background: linear-gradient(90deg, #e6a13a, #d97706); }
.output-ch--shock .output-ch__fill[data-tone='danger'] { background: linear-gradient(90deg, #dc5a60, #b91c1c); }
.output-ch[data-active='true'] { border-color: rgba(52, 199, 154, .4); box-shadow: 0 0 0 1px rgba(52, 199, 154, .18); }
.output-ch--shock[data-active='true'] { border-color: rgba(176, 106, 214, .4); box-shadow: 0 0 0 1px rgba(176, 106, 214, .18); }
.setup-page[data-external-theme='dark'] .output-rail { background: linear-gradient(118deg, rgba(52, 199, 154, .12), rgba(8, 24, 30, .42) 50%, rgba(34, 96, 164, .12)), rgba(8, 24, 30, .42); border-color: rgba(202, 255, 246, .18); box-shadow: inset 0 0 0 1px rgba(202, 255, 246, .12), 0 6px 16px rgba(0, 0, 0, .28); }
.setup-page[data-external-theme='dark'] .output-rail__title { color: #f4fffd; }
.setup-page[data-external-theme='dark'] .output-rail__route { color: #9bb1b7; background: rgba(202, 255, 246, .1); }
.setup-page[data-external-theme='dark'] .output-ch { background: rgba(8, 24, 30, .42); border-color: rgba(202, 255, 246, .14); }
.setup-page[data-external-theme='dark'] .output-ch__track { background: rgba(202, 255, 246, .12); }
.setup-page[data-external-theme='dark'] .output-ch__num { color: #f4fffd; }
/* 玩法运行卡里的控制滑块单独排布，别再套短标签胶囊样式。 */
.play-running__tunables { display: grid; grid-template-columns: repeat(2, minmax(0,1fr)); gap: 10px; margin-top: 10px; padding-top: 10px; border-top: 1px solid rgba(120,140,160,.18); }
.play-running__control-shelf { display: flex; flex-wrap: wrap; align-items: flex-start; justify-content: space-between; gap: 10px; margin-top: 10px; }
.play-running__control-note { display: flex; flex: 1 1 560px; flex-wrap: wrap; gap: 8px; margin-top: 0; }
.play-running__control-chip { display: inline-flex; align-items: center; padding: 6px 10px; border-radius: 999px; background: rgba(255,255,255,.46); border: 1px solid rgba(120,140,160,.16); color: #456273; font-size: 11px; line-height: 1.35; }
.play-running__control-chip--formula { max-width: 100%; border-color: rgba(255,178,75,.26); background: rgba(255,178,75,.12); color: #8a5a18; font-variant-numeric: tabular-nums; }
.play-running__control-chip--danger { border-color: rgba(220,90,96,.26); background: rgba(220,90,96,.12); color: #9b2a2a; }
.play-running__advanced-toggle { display: inline-flex; flex-direction: column; align-items: flex-start; justify-content: center; gap: 3px; min-width: 212px; padding: 10px 12px; border-radius: 16px; border: 1px solid rgba(120,140,160,.16); background: rgba(255,255,255,.42); color: #1f4d7a; cursor: pointer; transition: transform .18s ease, background .18s ease, border-color .18s ease, color .18s ease; }
.play-running__advanced-toggle:hover { transform: translateY(-1px); background: rgba(45,140,255,.08); border-color: rgba(45,140,255,.2); color: #17456b; }
.play-running__advanced-toggle strong { font-size: 12px; letter-spacing: .08em; text-transform: uppercase; }
.play-running__advanced-toggle small { font-size: 11px; line-height: 1.4; color: var(--muted); text-align: left; }
.play-running__sliderrow { display: flex; align-items: center; gap: 10px; width: 100%; }
.play-running__slider { flex: 1; min-width: 0; }
.play-running__tunables .tunable--play { align-items: stretch; flex-direction: column; gap: 8px; padding: 10px 12px; border-radius: 14px; background: rgba(255, 255, 255, .48); border-color: rgba(120, 140, 160, .18); box-shadow: inset 0 1px 0 rgba(255,255,255,.55); }
.play-running__tunables .tunable--play > span { width: auto; min-width: 0; white-space: normal; color: var(--ink); font-size: var(--t-caption); line-height: 1.35; letter-spacing: .04em; opacity: .92; }
.play-running__tunable-copy { display: flex; flex-direction: column; gap: 4px; }
.play-running__tunable-copy strong { font-size: 12px; color: var(--ink); letter-spacing: .08em; text-transform: uppercase; }
.play-running__tunable-copy small { font-size: 11px; line-height: 1.45; color: var(--muted); }
.play-running__tunables .tunable--play .tunable__num { width: auto; min-width: 84px; }
.play-running__micro-edit { display: grid; grid-template-columns: auto minmax(96px, 120px) auto; align-items: center; gap: 8px; min-height: 32px; padding: 5px 9px; border-radius: 12px; background: rgba(255,255,255,.42); border: 1px solid rgba(120,140,160,.16); color: #456273; }
.play-running__micro-edit span { font-size: 10px; letter-spacing: .12em; text-transform: uppercase; color: var(--muted); }
.play-running__micro-edit small { font-size: 10px; color: var(--muted); white-space: nowrap; text-align: right; }
.play-running__micro-input { width: 100%; min-width: 0; padding: 6px 8px; border-radius: 10px; border: 1px solid rgba(120,140,160,.2); background: rgba(255,255,255,.72); color: var(--ink); font-size: 12px; font-variant-numeric: tabular-nums; }
.play-running__inline-hint { display: block; padding: 0 2px; color: #8a5a18; font-size: 11px; line-height: 1.45; font-variant-numeric: tabular-nums; }
.play-running__advanced { margin-top: 10px; padding: 12px; border-radius: 18px; background: rgba(255,255,255,.22); border: 1px solid rgba(120,140,160,.14); }
.play-running__advanced .play-running__stop-map { margin-top: 0; margin-bottom: 12px; }
.play-running__advanced-head { display: flex; align-items: baseline; justify-content: space-between; gap: 12px; margin-bottom: 10px; }
.play-running__advanced-head strong { font-size: 12px; letter-spacing: .12em; text-transform: uppercase; color: var(--accent); }
.play-running__advanced-head span { font-size: 11px; line-height: 1.45; color: var(--muted); max-width: 520px; }
.play-running__tunables--advanced { margin-top: 0; padding-top: 0; border-top: 0; }
.play-running-advanced-enter-active,.play-running-advanced-leave-active { transition: opacity .2s ease, transform .2s ease; }
.play-running-advanced-enter-from,.play-running-advanced-leave-to { opacity: 0; transform: translateY(-6px); }
/* 传感器校准：明确告诉用户这是玩法判定用的折算尺，而不只是显示条。 */
.sensor-rail__scale { grid-area: scale; grid-column: 1 / -1; display: flex; flex-direction: column; gap: var(--s-2); width: 100%; margin-top: var(--s-1); padding-top: var(--s-2); border-top: 1px solid rgba(120,140,160,.14); }
.sensor-rail__scale-head { display: flex; align-items: center; justify-content: space-between; gap: var(--s-3); padding: 0 2px; }
.sensor-rail__scale-head strong { font-size: var(--t-eyebrow); letter-spacing: .12em; text-transform: uppercase; color: var(--accent); }
.sensor-rail__scale-head span { flex: 1 1 auto; font-size: var(--t-caption); color: var(--muted); line-height: var(--lh-body); min-width: 0; }
.sensor-rail__scale-toggle { flex-shrink: 0; border: 1px solid rgba(120,140,160,.16); background: rgba(255,255,255,.44); color: #1f4d7a; border-radius: 999px; padding: 4px 10px; font-size: 11px; cursor: pointer; }
.sensor-rail__scale-toggle:hover { background: rgba(45,140,255,.08); border-color: rgba(45,140,255,.22); }
.sensor-rail__scale-summary { display: flex; flex-wrap: wrap; gap: 8px; }
.sensor-rail__scale-summary span { display: inline-flex; align-items: center; min-height: 26px; padding: 0 10px; border-radius: 999px; border: 1px solid rgba(120, 140, 160, .16); background: rgba(255,255,255,.42); color: #456273; font-size: 11px; font-variant-numeric: tabular-nums; }
.sensor-rail__scale-summary span[data-tone='warn'] { background: rgba(230,161,58,.14); border-color: rgba(230,161,58,.22); color: #8a5a18; }
.sensor-rail__scale-summary span[data-tone='danger'] { background: rgba(220,90,96,.14); border-color: rgba(220,90,96,.22); color: #9b2a2a; }
.sensor-rail__scale-body { display: grid; grid-template-columns: repeat(2, minmax(240px, 1fr)); gap: var(--s-3); width: 100%; align-items: start; }
.sensor-scale-panel-enter-active,.sensor-scale-panel-leave-active { transition: opacity .18s ease, transform .18s ease; }
.sensor-scale-panel-enter-from,.sensor-scale-panel-leave-to { opacity: 0; transform: translateY(-4px); }
.sensor-scale { display: flex; flex-direction: column; gap: 12px; min-width: 0; padding: 14px 15px; border-radius: 16px; background: rgba(255, 255, 255, .44); border: 1px solid rgba(120, 140, 160, .18); box-shadow: inset 0 1px 0 rgba(255,255,255,.58); }
.sensor-scale__row { display: flex; align-items: flex-start; justify-content: space-between; gap: 10px; }
.sensor-scale__heading { display: flex; flex-direction: column; gap: 3px; min-width: 0; }
.sensor-scale__heading small { font-size: 11px; color: var(--muted); line-height: 1.4; }
.sensor-scale__name { font-size: var(--t-body-sm); font-weight: var(--fw-title); color: var(--ink); }
.sensor-scale__pills { display: flex; align-items: center; justify-content: flex-end; flex-wrap: wrap; gap: 8px; }
.sensor-scale__pill { display: inline-flex; align-items: center; padding: 4px 8px; border-radius: 999px; background: rgba(52, 199, 154, .16); color: #0b6b53; border: 1px solid rgba(52, 199, 154, .24); font-size: 11px; font-weight: 700; font-variant-numeric: tabular-nums; }
.sensor-scale__pill--warn { background: rgba(230, 161, 58, .18); color: #8a5a18; border-color: rgba(230, 161, 58, .28); }
.sensor-scale__value { display: inline-flex; align-items: center; padding: 4px 10px; border-radius: 999px; font-size: 11px; letter-spacing: .08em; text-transform: uppercase; font-variant-numeric: tabular-nums; color: #1f4d7a; background: rgba(174, 198, 240, .18); border: 1px solid rgba(120, 158, 200, .22); }
.sensor-scale__meter { position: relative; height: 8px; border-radius: 999px; background: rgba(120, 140, 160, .14); overflow: hidden; }
.sensor-scale__meter-fill { position: absolute; left: 0; top: 0; bottom: 0; border-radius: inherit; background: linear-gradient(90deg, #34c79a 0%, #2d8cff 52%, #ffb24b 100%); box-shadow: 0 0 14px rgba(45, 140, 255, .22); }
.sensor-scale__slider { width: 100%; }
.sensor-scale__fine { display: grid; grid-template-columns: minmax(124px, 144px) minmax(0, 1fr); gap: 10px 12px; align-items: stretch; }
.sensor-scale__num-field { display: grid; grid-template-columns: 1fr; align-content: center; gap: 6px; min-height: 100%; padding: 8px 10px; border-radius: 12px; background: rgba(255,255,255,.52); border: 1px solid rgba(120, 140, 160, .16); color: #456273; }
.sensor-scale__num-field span { font-size: 10px; letter-spacing: .12em; text-transform: uppercase; color: var(--muted); }
.sensor-scale__num-field small { font-size: 10px; color: var(--muted); white-space: nowrap; }
.sensor-scale__num-input { width: 100%; min-width: 0; padding: 6px 8px; border-radius: 10px; border: 1px solid rgba(120, 140, 160, .2); background: rgba(255,255,255,.72); color: var(--ink); font-size: 12px; font-variant-numeric: tabular-nums; }
.sensor-scale__quick { display: grid; grid-template-columns: repeat(2, minmax(0, 1fr)); gap: 8px; width: 100%; }
.sensor-scale__preset { display: inline-flex; align-items: center; justify-content: center; width: 100%; min-width: 0; border: 1px solid rgba(120, 140, 160, .16); background: rgba(255,255,255,.44); color: #456273; border-radius: 999px; min-height: 32px; padding: 0 12px; font-size: 11px; font-variant-numeric: tabular-nums; cursor: pointer; transition: transform .18s ease, background .18s ease, border-color .18s ease, color .18s ease; }
.sensor-scale__preset:hover { transform: translateY(-1px); background: rgba(45, 140, 255, .08); border-color: rgba(45, 140, 255, .22); color: #1f4d7a; }
.sensor-scale__preset[data-active='true'] { background: rgba(52, 199, 154, .16); border-color: rgba(52, 199, 154, .28); color: #0b6b53; }
.sensor-scale__threshold { display: flex; flex-direction: column; gap: 10px; padding: 12px 12px 10px; border-radius: 14px; background: linear-gradient(145deg, rgba(45,140,255,.08), rgba(255,255,255,.22)); border: 1px solid rgba(120, 140, 160, .14); }
.sensor-scale__threshold[data-tone='warn'] { background: linear-gradient(145deg, rgba(230,161,58,.14), rgba(255,255,255,.22)); border-color: rgba(230,161,58,.2); }
.sensor-scale__threshold[data-tone='danger'] { background: linear-gradient(145deg, rgba(220,90,96,.14), rgba(255,255,255,.22)); border-color: rgba(220,90,96,.2); }
.sensor-scale__threshold-head { display: flex; align-items: baseline; justify-content: space-between; gap: 10px; }
.sensor-scale__threshold-head strong { font-size: 11px; letter-spacing: .12em; text-transform: uppercase; color: var(--accent); }
.sensor-scale__threshold-head span { font-size: 11px; line-height: 1.45; color: var(--muted); max-width: 320px; text-align: right; }
.sensor-scale__threshold-track { position: relative; height: 12px; border-radius: 999px; background: rgba(120, 140, 160, .14); overflow: visible; }
.sensor-scale__threshold-fill { position: absolute; left: 0; top: 0; bottom: 0; border-radius: inherit; background: linear-gradient(90deg, #34c79a, #2d8cff); box-shadow: 0 0 12px rgba(45,140,255,.18); }
.sensor-scale__threshold-fill[data-tone='warn'] { background: linear-gradient(90deg, #f59e0b, #f97316); box-shadow: 0 0 12px rgba(245,158,11,.18); }
.sensor-scale__threshold-fill[data-tone='danger'] { background: linear-gradient(90deg, #ef4444, #dc2626); box-shadow: 0 0 12px rgba(239,68,68,.18); }
.sensor-scale__threshold-marker { position: absolute; top: -4px; width: 2px; height: 20px; border-radius: 999px; background: #1f4d7a; box-shadow: 0 0 0 3px rgba(255,255,255,.58), 0 0 10px rgba(31,77,122,.18); transform: translateX(-50%); }
.sensor-scale__threshold-marker::after { content: ''; position: absolute; left: 50%; top: -4px; width: 10px; height: 10px; border-radius: 50%; background: currentColor; transform: translateX(-50%); }
.sensor-scale__threshold-marker[data-tone='warn'] { background: #b45309; color: #b45309; }
.sensor-scale__threshold-marker[data-tone='danger'] { background: #b91c1c; color: #b91c1c; }
.sensor-scale__threshold-marker[data-overflow='true'] { box-shadow: 0 0 0 3px rgba(255,255,255,.58), 0 0 0 6px rgba(220,90,96,.12); }
.sensor-scale__threshold-meta { display: flex; flex-wrap: wrap; gap: 8px; }
.sensor-scale__threshold-pill { display: inline-flex; align-items: center; min-height: 28px; padding: 0 10px; border-radius: 999px; background: rgba(255,255,255,.54); border: 1px solid rgba(120,140,160,.14); color: #456273; font-size: 11px; font-variant-numeric: tabular-nums; }
.sensor-scale__threshold-pill[data-tone='warn'] { background: rgba(230,161,58,.14); border-color: rgba(230,161,58,.22); color: #8a5a18; }
.sensor-scale__threshold-pill[data-tone='danger'] { background: rgba(220,90,96,.14); border-color: rgba(220,90,96,.22); color: #9b2a2a; }
.sensor-scale__summary { display: flex; flex-wrap: wrap; gap: 8px; }
.sensor-scale__summary-chip { display: inline-flex; align-items: center; min-height: 28px; padding: 0 10px; border-radius: 999px; border: 1px solid rgba(120, 140, 160, .16); background: rgba(255,255,255,.52); color: #456273; font-size: 11px; font-variant-numeric: tabular-nums; }
.sensor-scale__summary-chip--accent[data-tone='info'] { border-color: rgba(45, 140, 255, .18); background: rgba(45, 140, 255, .08); color: #1f4d7a; }
.sensor-scale__summary-chip--accent[data-tone='warn'] { border-color: rgba(230, 161, 58, .26); background: rgba(230, 161, 58, .12); color: #8a5a18; }
.sensor-scale__summary-chip--accent[data-tone='danger'] { border-color: rgba(220, 90, 96, .28); background: rgba(220, 90, 96, .12); color: #9b2a2a; }
.sensor-scale__slider-meta { display: flex; align-items: center; justify-content: space-between; gap: 8px; font-size: 10px; letter-spacing: .1em; text-transform: uppercase; color: var(--muted); }
.sensor-scale__slider-meta span:nth-child(2) { flex: 1 1 auto; text-align: center; letter-spacing: .06em; text-transform: none; }
.sensor-scale[data-overflow='true'] { border-color: rgba(230, 161, 58, .24); background: linear-gradient(145deg, rgba(255, 214, 164, .18), rgba(255, 255, 255, .44)); }
.sensor-scale__hint { font-size: 11px; color: var(--muted); line-height: 1.45; }
.sensor-scale__slider,
.play-running__slider {
  --range-fill: 0%;
  --range-accent: #2d8cff;
  --range-accent-strong: #34c79a;
  appearance: none;
  -webkit-appearance: none;
  height: 26px;
  background: transparent;
  cursor: pointer;
}
.sensor-scale__slider::-webkit-slider-runnable-track,
.play-running__slider::-webkit-slider-runnable-track {
  height: 10px;
  border-radius: 999px;
  background:
    linear-gradient(90deg,
      var(--range-accent) 0%,
      var(--range-accent-strong) var(--range-fill),
      rgba(120, 140, 160, .18) var(--range-fill),
      rgba(120, 140, 160, .18) 100%);
  box-shadow: inset 0 1px 2px rgba(18, 42, 64, .14);
}
.sensor-scale__slider::-webkit-slider-thumb,
.play-running__slider::-webkit-slider-thumb {
  -webkit-appearance: none;
  width: 18px;
  height: 18px;
  margin-top: -4px;
  border-radius: 50%;
  border: 2px solid rgba(255,255,255,.92);
  background: linear-gradient(180deg, rgba(255,255,255,.96), rgba(226,236,244,.96));
  box-shadow: 0 4px 10px rgba(28, 52, 76, .18), 0 0 0 4px color-mix(in srgb, var(--range-accent) 16%, transparent);
}
.sensor-scale__slider:hover::-webkit-slider-thumb,
.play-running__slider:hover::-webkit-slider-thumb,
.sensor-scale__slider:focus-visible::-webkit-slider-thumb,
.play-running__slider:focus-visible::-webkit-slider-thumb {
  transform: scale(1.06);
  box-shadow: 0 6px 14px rgba(28, 52, 76, .22), 0 0 0 6px color-mix(in srgb, var(--range-accent) 22%, transparent);
}
.sensor-scale__slider:active::-webkit-slider-thumb,
.play-running__slider:active::-webkit-slider-thumb {
  transform: scale(.96);
  box-shadow: 0 3px 8px rgba(28, 52, 76, .18), 0 0 0 8px color-mix(in srgb, var(--range-accent) 18%, transparent);
}
.sensor-scale__slider::-moz-range-track,
.play-running__slider::-moz-range-track {
  height: 10px;
  border: 0;
  border-radius: 999px;
  background:
    linear-gradient(90deg,
      var(--range-accent) 0%,
      var(--range-accent-strong) var(--range-fill),
      rgba(120, 140, 160, .18) var(--range-fill),
      rgba(120, 140, 160, .18) 100%);
  box-shadow: inset 0 1px 2px rgba(18, 42, 64, .14);
}
.sensor-scale__slider::-moz-range-thumb,
.play-running__slider::-moz-range-thumb {
  width: 18px;
  height: 18px;
  border-radius: 50%;
  border: 2px solid rgba(255,255,255,.92);
  background: linear-gradient(180deg, rgba(255,255,255,.96), rgba(226,236,244,.96));
  box-shadow: 0 4px 10px rgba(28, 52, 76, .18);
}
.sensor-scale__slider:hover::-moz-range-thumb,
.play-running__slider:hover::-moz-range-thumb,
.sensor-scale__slider:focus-visible::-moz-range-thumb,
.play-running__slider:focus-visible::-moz-range-thumb {
  box-shadow: 0 6px 14px rgba(28, 52, 76, .22), 0 0 0 6px color-mix(in srgb, var(--range-accent) 22%, transparent);
}
.tunable { display: flex; align-items: center; gap: 6px; min-width: 0; padding: 4px 8px; border-radius: 999px; background: rgba(255, 255, 255, .36); border: 1px solid rgba(120, 140, 160, .16); font-size: var(--t-caption); color: var(--muted); }
.tunable > span { white-space: nowrap; opacity: .85; flex-shrink: 0; width: 26px; text-align: left; }
.tunable__num { font-style: normal; font-variant-numeric: tabular-nums; color: var(--ink); font-size: var(--t-eyebrow); flex-shrink: 0; width: 30px; text-align: right; white-space: nowrap; }
.setup-page[data-external-theme='dark'] .play-running__tunables { border-color: rgba(202,255,246,.12); }
.setup-page[data-external-theme='dark'] .play-running__control-chip { background: rgba(255,255,255,.05); border-color: rgba(202,255,246,.1); color: #cfeee6; }
.setup-page[data-external-theme='dark'] .play-running__control-chip--formula { background: rgba(230,161,58,.16); border-color: rgba(230,161,58,.24); color: #ffd18a; }
.setup-page[data-external-theme='dark'] .play-running__control-chip--danger { background: rgba(220,90,96,.18); border-color: rgba(220,90,96,.24); color: #ffb5bf; }
.setup-page[data-external-theme='dark'] .play-running__advanced-toggle { background: rgba(255,255,255,.05); border-color: rgba(202,255,246,.1); color: #d2ebf2; }
.setup-page[data-external-theme='dark'] .play-running__advanced-toggle:hover { background: rgba(45,140,255,.16); border-color: rgba(132,187,255,.18); color: #b7d3ff; }
.setup-page[data-external-theme='dark'] .play-running__advanced-toggle small { color: #9bb1b7; }
.setup-page[data-external-theme='dark'] .play-running__tunables .tunable--play { background: rgba(8,24,30,.42); border-color: rgba(202,255,246,.14); box-shadow: inset 0 1px 0 rgba(202,255,246,.08); }
.setup-page[data-external-theme='dark'] .play-running__tunables .tunable--play > span { color: #f4fffd; }
.setup-page[data-external-theme='dark'] .play-running__tunable-copy strong { color: #f4fffd; }
.setup-page[data-external-theme='dark'] .play-running__tunable-copy small { color: #9bb1b7; }
.setup-page[data-external-theme='dark'] .play-running__micro-edit { background: rgba(255,255,255,.05); border-color: rgba(202,255,246,.1); color: #cfeee6; }
.setup-page[data-external-theme='dark'] .play-running__micro-edit span,
.setup-page[data-external-theme='dark'] .play-running__micro-edit small { color: #9bb1b7; }
.setup-page[data-external-theme='dark'] .play-running__micro-input { background: rgba(8,24,30,.7); border-color: rgba(202,255,246,.14); color: #f4fffd; }
.setup-page[data-external-theme='dark'] .play-running__inline-hint { color: #ffd18a; }
.setup-page[data-external-theme='dark'] .play-running__advanced { background: rgba(255,255,255,.03); border-color: rgba(202,255,246,.1); }
.setup-page[data-external-theme='dark'] .play-running__advanced-head strong { color: #8ad9cb; }
.setup-page[data-external-theme='dark'] .play-running__advanced-head span { color: #9bb1b7; }
.setup-page[data-external-theme='dark'] .sensor-rail__scale-head strong { color: #8ad9cb; }
.setup-page[data-external-theme='dark'] .sensor-rail__scale-head span { color: #9bb1b7; }
.setup-page[data-external-theme='dark'] .sensor-rail__scale { border-top-color: rgba(202,255,246,.1); }
.setup-page[data-external-theme='dark'] .sensor-rail__scale-toggle { background: rgba(255,255,255,.05); border-color: rgba(202,255,246,.1); color: #b7d3ff; }
.setup-page[data-external-theme='dark'] .sensor-rail__scale-summary span { background: rgba(255,255,255,.05); border-color: rgba(202,255,246,.1); color: #cfeee6; }
.setup-page[data-external-theme='dark'] .sensor-rail__scale-summary span[data-tone='warn'] { background: rgba(230,161,58,.18); border-color: rgba(230,161,58,.24); color: #ffd18a; }
.setup-page[data-external-theme='dark'] .sensor-rail__scale-summary span[data-tone='danger'] { background: rgba(220,90,96,.18); border-color: rgba(220,90,96,.24); color: #ffb5bf; }
.setup-page[data-external-theme='dark'] .sensor-scale { background: rgba(8,24,30,.42); border-color: rgba(202,255,246,.14); box-shadow: inset 0 1px 0 rgba(202,255,246,.08); }
.setup-page[data-external-theme='dark'] .sensor-scale[data-overflow='true'] { background: linear-gradient(145deg, rgba(94, 57, 14, .32), rgba(8,24,30,.42)); border-color: rgba(230, 161, 58, .26); }
.setup-page[data-external-theme='dark'] .sensor-scale__heading small { color: #9bb1b7; }
.setup-page[data-external-theme='dark'] .sensor-scale__name { color: #f4fffd; }
.setup-page[data-external-theme='dark'] .sensor-scale__pill { background: rgba(52, 199, 154, .16); color: #9ff4bf; border-color: rgba(52, 199, 154, .28); }
.setup-page[data-external-theme='dark'] .sensor-scale__pill--warn { background: rgba(230, 161, 58, .2); color: #ffd18a; border-color: rgba(230, 161, 58, .28); }
.setup-page[data-external-theme='dark'] .sensor-scale__value { color: #9cc0ff; background: rgba(174,198,240,.14); border-color: rgba(120,158,200,.2); }
.setup-page[data-external-theme='dark'] .sensor-scale__num-field { background: rgba(255,255,255,.05); border-color: rgba(202,255,246,.1); color: #cfeee6; }
.setup-page[data-external-theme='dark'] .sensor-scale__num-field span,
.setup-page[data-external-theme='dark'] .sensor-scale__num-field small { color: #9bb1b7; }
.setup-page[data-external-theme='dark'] .sensor-scale__num-input { background: rgba(8,24,30,.7); border-color: rgba(202,255,246,.14); color: #f4fffd; }
.setup-page[data-external-theme='dark'] .sensor-scale__preset { background: rgba(255,255,255,.05); border-color: rgba(202,255,246,.1); color: #cfeee6; }
.setup-page[data-external-theme='dark'] .sensor-scale__preset:hover { background: rgba(45,140,255,.16); border-color: rgba(132,187,255,.18); color: #b7d3ff; }
.setup-page[data-external-theme='dark'] .sensor-scale__preset[data-active='true'] { background: rgba(52, 199, 154, .16); border-color: rgba(52, 199, 154, .28); color: #9ff4bf; }
.setup-page[data-external-theme='dark'] .sensor-scale__threshold { background: linear-gradient(145deg, rgba(45,140,255,.14), rgba(255,255,255,.04)); border-color: rgba(202,255,246,.1); }
.setup-page[data-external-theme='dark'] .sensor-scale__threshold[data-tone='warn'] { background: linear-gradient(145deg, rgba(230,161,58,.2), rgba(255,255,255,.04)); border-color: rgba(230,161,58,.22); }
.setup-page[data-external-theme='dark'] .sensor-scale__threshold[data-tone='danger'] { background: linear-gradient(145deg, rgba(220,90,96,.2), rgba(255,255,255,.04)); border-color: rgba(220,90,96,.22); }
.setup-page[data-external-theme='dark'] .sensor-scale__threshold-head strong { color: #8ad9cb; }
.setup-page[data-external-theme='dark'] .sensor-scale__threshold-head span { color: #9bb1b7; }
.setup-page[data-external-theme='dark'] .sensor-scale__threshold-track { background: rgba(202,255,246,.12); }
.setup-page[data-external-theme='dark'] .sensor-scale__threshold-marker { background: #cfeee6; color: #cfeee6; box-shadow: 0 0 0 3px rgba(8,24,30,.82), 0 0 10px rgba(207,238,230,.18); }
.setup-page[data-external-theme='dark'] .sensor-scale__threshold-marker[data-tone='warn'] { background: #ffd18a; color: #ffd18a; }
.setup-page[data-external-theme='dark'] .sensor-scale__threshold-marker[data-tone='danger'] { background: #ffb5bf; color: #ffb5bf; }
.setup-page[data-external-theme='dark'] .sensor-scale__threshold-pill { background: rgba(255,255,255,.05); border-color: rgba(202,255,246,.1); color: #cfeee6; }
.setup-page[data-external-theme='dark'] .sensor-scale__threshold-pill[data-tone='warn'] { background: rgba(230,161,58,.18); border-color: rgba(230,161,58,.24); color: #ffd18a; }
.setup-page[data-external-theme='dark'] .sensor-scale__threshold-pill[data-tone='danger'] { background: rgba(220,90,96,.18); border-color: rgba(220,90,96,.24); color: #ffb5bf; }
.setup-page[data-external-theme='dark'] .sensor-scale__summary-chip { background: rgba(255,255,255,.05); border-color: rgba(202,255,246,.1); color: #cfeee6; }
.setup-page[data-external-theme='dark'] .sensor-scale__summary-chip--accent[data-tone='info'] { background: rgba(45,140,255,.16); border-color: rgba(132,187,255,.16); color: #b7d3ff; }
.setup-page[data-external-theme='dark'] .sensor-scale__summary-chip--accent[data-tone='warn'] { background: rgba(230,161,58,.18); border-color: rgba(230,161,58,.24); color: #ffd18a; }
.setup-page[data-external-theme='dark'] .sensor-scale__summary-chip--accent[data-tone='danger'] { background: rgba(220,90,96,.18); border-color: rgba(220,90,96,.24); color: #ffb5bf; }
.setup-page[data-external-theme='dark'] .sensor-scale__slider-meta { color: #9bb1b7; }
.setup-page[data-external-theme='dark'] .sensor-scale__hint { color: #9bb1b7; }
.setup-page[data-external-theme='dark'] .sensor-scale__slider::-webkit-slider-thumb,
.setup-page[data-external-theme='dark'] .play-running__slider::-webkit-slider-thumb,
.setup-page[data-external-theme='dark'] .sensor-scale__slider::-moz-range-thumb,
.setup-page[data-external-theme='dark'] .play-running__slider::-moz-range-thumb {
  border-color: rgba(208, 241, 247, .24);
  background: linear-gradient(180deg, rgba(214, 236, 242, .95), rgba(112, 149, 170, .92));
}
.setup-page[data-external-theme='dark'] .tunable__num { color: #f4fffd; }
.setup-page[data-external-theme='dark'] .tavern-entry-button {
  border-color: rgba(255, 202, 134, .34);
  color: #fff3dd;
  background:
    radial-gradient(90% 120% at 18% 8%, rgba(255,226,181,.26), transparent 42%),
    linear-gradient(135deg, #d98a37 0%, #b85a31 54%, #7a332d 100%);
  box-shadow:
    0 16px 34px rgba(0,0,0,.28),
    0 0 28px rgba(255, 141, 69, .16),
    0 0 0 1px rgba(255,255,255,.08) inset,
    0 1px 0 rgba(255,232,192,.22) inset;
}
@media (max-width: 720px) {
  .console-card__head { flex-direction: column; align-items: stretch; gap: var(--s-2); }
  .console-card__head .head-actions { justify-content: flex-start; }
  .console-card__head .head-actions :deep(.el-button) { flex: 1 1 auto; }
  .tavern-entry-button { flex: 1 1 100%; width: 100%; min-height: 54px; }
  .mode-rail { align-items: stretch; flex-direction: column; border-radius: 18px; }
  .mode-rail__notice { justify-content: center; text-align: center; white-space: normal; }
  .mode-rail__chips { width: 100%; justify-content: space-between; }
  .mode-rail__chip { flex: 1 1 0; justify-content: center; }
  .console-card--chat .chat-chips--games,
  .console-card--chat .chat-chips--sensors { flex-wrap: wrap; overflow: visible; }
  .console-card--chat .chat-chips__compact-field { flex-direction: column; align-items: stretch; width: 100%; min-width: 0; }
  .console-card--chat .chat-chips__compact-select { width: 100%; }
  .console-card--chat .chat-chips--sensors .chat-chips__compact-field { flex-basis: 100%; }
  .console-card--chat .chat-chips__hint { width: 100%; max-width: none; justify-content: center; white-space: normal; }
  .sensor-rail__scale-body { grid-template-columns: 1fr; }
  .sensor-rail__scale-head { flex-direction: column; align-items: flex-start; }
  .sensor-rail__scale-toggle { width: 100%; }
  .sensor-scale__fine { grid-template-columns: 1fr; }
  .sensor-scale__num-field { justify-items: flex-start; }
  .sensor-scale__threshold-head { flex-direction: column; align-items: flex-start; }
  .sensor-scale__threshold-head span { max-width: none; text-align: left; }
  .play-running__micro-edit { grid-template-columns: 1fr; justify-items: flex-start; }
  .play-running__control-shelf { flex-direction: column; }
  .play-running__control-note { flex-basis: auto; }
  .play-running__advanced-toggle { width: 100%; min-width: 0; }
  .play-running__advanced-head { flex-direction: column; align-items: flex-start; }
}



/* Recent command timeline — also inside the chat card. */
.command-timeline { display: flex; flex-direction: column; gap: var(--s-2); }
.command-timeline__head { display: flex; align-items: baseline; gap: var(--s-3); }
.command-timeline__label { font-size: var(--t-eyebrow); font-weight: var(--fw-title); letter-spacing: .12em; text-transform: uppercase; color: var(--accent); }
.command-timeline__count { font-size: var(--t-eyebrow); color: var(--muted); }
.command-timeline__hint { font-size: var(--t-caption); color: var(--muted); }
.command-timeline__toggle { margin-left: auto; border: 1px solid rgba(120, 140, 160, .16); background: rgba(255,255,255,.42); color: #1f4d7a; border-radius: 999px; padding: 4px 10px; font-size: 11px; cursor: pointer; }
.command-timeline__toggle:hover { background: rgba(45, 140, 255, .08); border-color: rgba(45, 140, 255, .22); }
.command-diagnostics { display: grid; grid-template-columns: .6fr .5fr minmax(0, 1.7fr); gap: var(--s-2); padding: 6px; border-radius: 999px; border: 1px solid rgba(120, 140, 160, .16); background: linear-gradient(118deg, rgba(52, 199, 154, .1), rgba(255,255,255,.38) 52%, rgba(45, 140, 255, .06)); }
.command-diagnostics[data-tone='warn'] { background: linear-gradient(118deg, rgba(230, 161, 58, .16), rgba(255,255,255,.42) 52%, rgba(220, 90, 96, .08)); border-color: rgba(230, 161, 58, .22); }
.command-diagnostics__tile { min-width: 0; display: flex; align-items: center; gap: 6px; padding: 5px 10px; border-radius: 999px; background: rgba(255,255,255,.44); box-shadow: inset 0 0 0 1px rgba(255,255,255,.3); }
.command-diagnostics__tile strong { color: var(--ink); font-size: var(--t-body-sm); font-weight: var(--fw-title); line-height: 1.1; white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
.command-diagnostics__tile em { color: var(--muted); font-style: normal; font-size: var(--t-caption); white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
.command-timeline__list { list-style: none; margin: 0; padding: 0; display: flex; flex-direction: column; gap: var(--s-1); max-height: 168px; overflow-y: auto; }
.command-row { display: grid; grid-template-columns: 76px 58px 68px 1fr minmax(112px, 1fr) 56px; align-items: center; gap: var(--s-2); padding: 6px 10px; border-radius: 8px; background: rgba(255, 255, 255, .42); border: 1px solid rgba(120, 140, 160, .14); font-size: var(--t-caption); }
.command-row__time { font-variant-numeric: tabular-nums; color: var(--muted); white-space: nowrap; }
.command-row__source { font-size: 10px; letter-spacing: .12em; text-transform: uppercase; color: var(--accent); }
.command-row[data-source='ai'] .command-row__source { color: #6c4ec9; }
.command-row[data-source='system'] .command-row__source { color: #8a5a18; }
.command-row__route { font-size: 10px; color: #0b6b53; padding: 2px 6px; border-radius: 999px; background: rgba(52, 199, 154, .14); text-align: center; white-space: nowrap; }
.command-row__action { font-family: Menlo, Monaco, Consolas, monospace; color: var(--ink); font-weight: var(--fw-title); }
.command-row__param { color: var(--muted); white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
.command-row__status { text-align: center; font-size: 10px; letter-spacing: .08em; padding: 2px 6px; border-radius: 999px; background: rgba(52, 199, 154, .18); color: #0b6b53; }
.command-row__status[data-state='fail'] { background: rgba(230, 90, 90, .18); color: #9b2a2a; }
.setup-page[data-external-theme='dark'] .command-diagnostics { background: linear-gradient(118deg, rgba(52, 199, 154, .1), rgba(8, 24, 30, .42) 52%, rgba(45, 140, 255, .1)); border-color: rgba(202, 255, 246, .12); }
.setup-page[data-external-theme='dark'] .command-diagnostics[data-tone='warn'] { background: linear-gradient(118deg, rgba(230, 161, 58, .14), rgba(8, 24, 30, .42) 52%, rgba(220, 90, 96, .12)); border-color: rgba(230, 161, 58, .18); }
.setup-page[data-external-theme='dark'] .command-diagnostics__tile { background: rgba(255,255,255,.05); box-shadow: inset 0 0 0 1px rgba(202,255,246,.08); }
.setup-page[data-external-theme='dark'] .command-diagnostics__tile strong { color: #f4fffd; }
.setup-page[data-external-theme='dark'] .command-timeline__toggle { background: rgba(255,255,255,.05); border-color: rgba(202,255,246,.1); color: #b7d3ff; }
.command-timeline-enter-active,.command-timeline-leave-active { transition: opacity .18s ease, transform .18s ease; }
.command-timeline-enter-from,.command-timeline-leave-to { opacity: 0; transform: translateY(-4px); }
.setup-page[data-external-theme='dark'] .command-row { background: rgba(8, 24, 30, .42); border-color: rgba(202, 255, 246, .12); }
.setup-page[data-external-theme='dark'] .command-row__action { color: #f4fffd; }
.setup-page[data-external-theme='dark'] .command-row__route { color: #9ff4bf; background: rgba(52, 199, 154, .18); }
.setup-page[data-external-theme='dark'] .command-row__status { background: rgba(52, 199, 154, .22); color: #9ff4bf; }
.setup-page[data-external-theme='dark'] .command-row__status[data-state='fail'] { background: rgba(230, 90, 90, .24); color: #f6a5a5; }
@media (max-width: 720px) {
  .command-diagnostics { grid-template-columns: 1fr; }
  .command-row { grid-template-columns: 68px 1fr 58px; grid-template-areas: "time action status" "source route param"; row-gap: 5px; }
  .command-row__time { grid-area: time; }
  .command-row__source { grid-area: source; }
  .command-row__route { grid-area: route; justify-self: start; }
  .command-row__action { grid-area: action; min-width: 0; overflow: hidden; text-overflow: ellipsis; }
  .command-row__param { grid-area: param; }
  .command-row__status { grid-area: status; }
}

/* Bridge and model form one continuous story-control surface. */
.console-card--bridge {
  position:relative;
  overflow:hidden;
  background:
    linear-gradient(142deg, rgba(255,255,255,.14), transparent 42%),
    var(--paper);
  box-shadow:0 18px 40px rgba(52,79,88,.12), inset 0 0 0 1px rgba(255,255,255,.22), inset 0 1px 0 rgba(255,255,255,.4), inset 0 -1px rgba(73,109,116,.14);
}

.console-card--bridge::before,
.console-card--bridge::after {
  content:'';
  position:absolute;
  pointer-events:none;
}

.console-card--bridge::before {
  inset:0;
  z-index:0;
  background:linear-gradient(160deg, rgba(255,255,255,.2) 0%, rgba(255,255,255,.04) 38%, transparent 70%);
  background-repeat:no-repeat;
  opacity:.85;
}

.console-card--bridge > * { position:relative; z-index:1; }


.device-mode-row { display: flex; flex-wrap: wrap; gap: var(--s-2); margin-top: var(--s-4); }
.device-mode-chip {
  display: inline-flex;
  align-items: center;
  gap: var(--s-2);
  padding: var(--s-1) var(--s-2);
  border-radius: 999px;
  font-size: var(--t-eyebrow);
  font-weight: var(--fw-title);
  letter-spacing: .12em;
  background: rgba(255, 255, 255, .45);
  color: #2f4855;
  border: 1px solid rgba(120, 140, 160, .22);
  backdrop-filter: blur(10px) saturate(1.2);
  -webkit-backdrop-filter: blur(10px) saturate(1.2);
  max-width: 100%;
  min-width: 0;
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
  overflow-wrap: anywhere;
}
.device-mode-chip > strong,
.device-mode-chip > span:not(.device-mode-chip__dot) {
  min-width: 0;
  overflow: hidden;
  text-overflow: ellipsis;
}
.device-mode-chip__dot { width: 6px; height: 6px; border-radius: 50%; background: #9bb1b7; box-shadow: 0 0 4px rgba(155, 177, 183, .45); }
.device-mode-chip[data-state='on'] { background: rgba(120, 225, 155, .22); color: #0b5e3a; border-color: rgba(120, 225, 155, .38); }
.device-mode-chip[data-state='on'] .device-mode-chip__dot { background: #34c79a; box-shadow: 0 0 6px rgba(52, 199, 154, .6); }
.device-mode-chip[data-state='off'] { background: rgba(255, 255, 255, .4); color: #6a8086; }
.device-mode-chip[data-state='info'] { background: rgba(174, 198, 240, .18); color: #1f4d7a; border-color: rgba(120, 158, 200, .28); }
.device-mode-chip[data-state='warn'] { background: rgba(230, 161, 58, .22); color: #8a5a18; border-color: rgba(230, 161, 58, .36); }
.device-mode-chip[data-state='warn'] .device-mode-chip__dot { background: #e6a13a; box-shadow: 0 0 6px rgba(230, 161, 58, .55); }
.empty-state { margin-top: var(--s-5); padding: var(--s-5); color:var(--muted); background:var(--soft); border:1px solid rgba(255,255,255,.7); border-radius:6px; }
.console-actions--bottom { margin-top: var(--s-5); }
.console-card--device-session .console-actions--bottom,
.console-card--bridge .console-actions--bottom { margin-top:auto; padding-top:var(--s-5); border-top: 1px solid rgba(107, 133, 140, .14); }
.bridge-card__footer { justify-content: flex-end; gap: var(--s-2); }


.bridge-facts { display:grid; grid-template-columns:repeat(2, minmax(0,1fr)); gap: 0 var(--s-5); margin-top: var(--s-4); }
.bridge-facts div { display:flex; justify-content:space-between; gap: var(--s-3); min-width:0; padding: var(--s-2) 0; border-bottom:1px solid rgba(107,133,140,.14); font-size: var(--t-body-sm); align-items: center; }
.bridge-facts div:last-child { border-bottom: 0; }
.bridge-facts span { color:var(--muted); white-space:nowrap; font-size: var(--t-caption); }
.bridge-facts strong { min-width:0; overflow:hidden; text-overflow:ellipsis; white-space:nowrap; text-align:right; font-weight: var(--fw-title); color: var(--ink); font-size: var(--t-body-sm); }

/* 输出安全表单：2x2 数值栅格，与剧情模型同节奏 */


.model-form { display:grid; grid-template-columns:1fr; gap: var(--s-2); margin-top: var(--s-1); }
.model-form :deep(.el-select) { width:100%; }
.model-form :deep(.el-input__wrapper), .model-form :deep(.el-select__wrapper) { min-height:34px; border-radius:5px; background:rgba(255,255,255,.56); box-shadow:0 0 0 1px rgba(255,255,255,.78) inset, 0 2px 8px rgba(44,73,80,.04); }
.model-summary {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: var(--s-3);
  margin-top: var(--s-1);
  padding: var(--s-3);
  border-radius: 14px;
  border: 1px solid rgba(120, 140, 160, .16);
  background: linear-gradient(118deg, rgba(52,199,154,.12), rgba(255,255,255,.42));
}
.model-summary__main {
  display: flex;
  flex-direction: column;
  gap: 3px;
  min-width: 0;
}
.model-summary__main span {
  color: var(--accent);
  font-size: var(--t-eyebrow);
  letter-spacing: .12em;
  text-transform: uppercase;
}
.model-summary__main strong {
  min-width: 0;
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
  color: var(--ink);
  font-size: var(--t-body-sm);
}
.model-summary__main em {
  color: var(--muted);
  font-style: normal;
  font-size: var(--t-caption);
}
/* .model-footer is no longer used */



.setup-info-grid { display: grid; grid-template-columns: repeat(2, minmax(0, 1fr)); gap: var(--s-5); margin-top: var(--s-5); }
@media (max-width: 920px) { .setup-info-grid { grid-template-columns: 1fr; } }


/* The bridge card is a single glass surface that now contains both
   the bridge facts AND the model form (the model card is gone).
   The two sections are split by a hairline divider; each section
   has its own title and primary action. */
.console-card--bridge { display:flex; flex-direction:column; }
.bridge-section { display:flex; flex-direction:column; gap: var(--s-2); }
.bridge-section__title {
  margin:0 0 2px;
  font-size: var(--t-eyebrow);
  line-height: var(--lh-snug);
  font-weight: var(--fw-title);
  letter-spacing:.08em;
  text-transform:uppercase;
  color:var(--muted);
}
.bridge-divider {
  position: relative;
  height: 1px;
  margin: var(--s-5) 0 var(--s-5);
  background: linear-gradient(90deg, transparent, rgba(107,133,140,.26) 12%, rgba(107,133,140,.26) 88%, transparent);
}
.bridge-divider::after {
  content: '';
  position: absolute;
  left: 50%;
  top: -3px;
  transform: translateX(-50%);
  width: 36px;
  height: 4px;
  border-radius: 2px;
  background: linear-gradient(90deg, rgba(120, 218, 208, .55), rgba(80, 158, 200, .45));
  opacity: .55;
  filter: blur(.2px);
}
.bridge-section__actions {
  display:flex;
  align-items:center;
  justify-content:flex-end;
  gap: var(--s-2);
  margin-top: var(--s-1);
}
.bridge-section__actions--row {
  justify-content:space-between;
  margin-top: var(--s-2);
}
.bridge-section__hint {
  color:var(--muted);
  font-size: var(--t-caption);
}
.bridge-section .bridge-facts { margin-top:0; }
.console-card--bridge > .bridge-section:last-of-type .model-form { flex:1 1 auto; }

.transport-hint { margin: var(--s-4) 0 0; color:var(--muted); font-size: var(--t-caption); line-height: var(--lh-body); }
/* Slot content for SetupInstallCard — the install verification tags
   that the parent injects via the #advanced slot. */

/* Dark theme — 暗色下的内嵌卡片在 WebGL/CSS 回退下保持一致对比 */
.setup-page[data-external-theme='dark'] .console-card--install .install-card,
.setup-page[data-external-theme='dark'] .console-card--faq,
.setup-page[data-external-theme='dark'] .console-card--faq .setup-faq {
  background: rgba(8, 33, 39, 0.42);
  border-color: rgba(202, 255, 246, 0.22);
  box-shadow: 0 0 0 1px rgba(125, 255, 231, 0.04), 0 14px 30px rgba(0, 0, 0, 0.28), inset 0 1px rgba(225, 255, 250, 0.12);
  color: var(--ink);
}
.setup-page[data-external-theme='dark'] .console-card--install .install-card__title,
.setup-page[data-external-theme='dark'] .console-card--faq :deep(.el-collapse-item__header) { color: #effaf8; }
.setup-page[data-external-theme='dark'] .console-card--install .install-card ol,
.setup-page[data-external-theme='dark'] .console-card--install .install-note,
.setup-page[data-external-theme='dark'] .console-card--faq :deep(.el-collapse-item__content) { color: #b8d0cb; }
.setup-page[data-external-theme='dark'] .setup-faq :deep(.el-collapse-item__header) { border-bottom-color: rgba(202, 255, 246, 0.12); }
.setup-page[data-external-theme='dark'] .console-card--install .install-card code,
.setup-page[data-external-theme='dark'] .console-card--faq .setup-faq code,
.setup-page[data-external-theme='dark'] .console-card--install .install-note code { background: rgba(8, 33, 39, 0.6); color: #98e0d2; }
.setup-page[data-external-theme='dark'] .model-summary { background: linear-gradient(118deg, rgba(52,199,154,.12), rgba(255,255,255,.04)); border-color: rgba(202,255,246,.12); }
.setup-page[data-external-theme='dark'] .model-summary__main strong { color: #f4fffd; }
.setup-page[data-external-theme='dark'] .model-summary__main em { color: #9bb1b7; }

.mono { font-family:Menlo, Monaco, Consolas, monospace; word-break:break-all; }

.setup-footer-tag {
  margin: var(--s-6) var(--s-1) var(--s-2);
  display: flex;
  align-items: center;
  gap: var(--s-2);
  font-size: var(--t-eyebrow);
  letter-spacing: .12em;
  color: var(--muted);
  opacity: .8;
}
.setup-footer-tag__dot {
  width: 6px; height: 6px; border-radius: 50%;
  background: linear-gradient(135deg, #34c79a, #0c8a7e);
  box-shadow: 0 0 6px rgba(52,199,154,.55);
}
.setup-page[data-external-theme='dark'] .setup-footer-tag { color: #8fb0aa; }
.setup-page[data-external-theme='dark'] .setup-footer-tag__dot { background: linear-gradient(135deg, #6ee7b9, #0fae94); box-shadow: 0 0 6px rgba(110,231,185,.6); }

@media (max-width: 1040px) {
  .console-hero { grid-template-columns:1fr; }
  .console-grid { grid-template-columns: 1fr; }
  .hero-host { grid-template-columns: 1fr; gap: var(--s-4); padding: var(--s-5); }
  .hero-compact { grid-template-columns: 1fr; align-items: stretch; }
  .hero-compact__chips { justify-content: flex-start; }
  .hero-actions--compact { justify-content: flex-start; }
  .hero-metrics { border-left: 0; border-top: 1px solid rgba(120,140,160,.22); }
  .metric-tile { border-right: 0; }
  .hero-band { opacity: .5; }
}

@media (max-width: 760px) {
  .setup-page { padding: var(--s-4) var(--s-3) 120px; }
  .setup-provision { padding: var(--s-4); }
  .console-hero { grid-template-columns:1fr; }
  .console-hero__guide, .console-card { padding: var(--s-4); }
  .console-hero[data-compact='true'] .hero-host { padding: var(--s-3); }
  .hero-compact__copy h2 { font-size: var(--t-title-sm); }
  .hero-actions--compact { flex-wrap: wrap; }
  .console-header { align-items:flex-start; }
  .console-grid { grid-template-columns:1fr; }
  .bridge-facts { grid-template-columns:1fr; }
  .model-summary { align-items: stretch; flex-direction: column; }
  .model-footer { align-items:flex-start; flex-direction:column; }
  /* Tighten the hero stepper: smaller dots and labels, but keep the rail
     continuous so the 5-step story still reads. */
  .hero-stepper { padding: var(--s-3) var(--s-4) var(--s-4); gap: var(--s-1); }
  .hero-stepper__dot { width:18px; height:18px; }
  .hero-stepper__rail { top: 21px; }
  .hero-stepper__label { font-size: var(--t-eyebrow); line-height: var(--lh-tight);; }
}

@media (max-width: 500px) {
  .console-header__actions { justify-content:flex-end; }
  /* On very narrow screens the 5 labels get cramped; show only the
     active step's label so the rail still tells the story. */
  .hero-stepper__item:not([data-state='active']) .hero-stepper__label { visibility:hidden; }
  .hero-stepper__item[data-state='active'] .hero-stepper__label { visibility:visible; }
}

/* A single effective theme drives the page, embedded wizard, and WebGL material. */
.setup-page[data-external-theme='dark'] {
  --ink: #effaf8;
  --muted: #a7c2bd;
  --line: rgba(196, 255, 244, .25);
  --paper: rgba(8, 33, 39, .48);
  --soft: rgba(25, 74, 76, .36);
  --accent: #7ae7d2;
  /* Dark variant of the same Honor halos — lower opacity so the deep
     base still reads as night. The glass cards on top refract the
     same colored light, just dimmer. */
  background:
    radial-gradient(60% 50% at 4% 6%, rgba(255, 130, 100, .18) 0%, rgba(255, 130, 100, 0) 62%),
    radial-gradient(56% 50% at 96% 4%, rgba(80, 200, 180, .22) 0%, rgba(80, 200, 180, 0) 62%),
    radial-gradient(52% 48% at 6% 96%, rgba(150, 130, 220, .2) 0%, rgba(150, 130, 220, 0) 62%),
    radial-gradient(60% 54% at 96% 96%, rgba(230, 170, 90, .18) 0%, rgba(230, 170, 90, 0) 62%),
    linear-gradient(145deg, #0d1619 0%, #132023 47%, #171a29 100%) !important;
  border-color:rgba(207, 255, 247, .22) !important;
}
.setup-page[data-external-theme='dark']::before,
.setup-page[data-external-theme='dark']::after { display:none; }
.setup-page[data-external-theme='dark'] .liquid-scene--hero { background:radial-gradient(70% 55% at 4% 8%, rgba(255, 130, 100, .26) 0%, rgba(255, 130, 100, 0) 60%), radial-gradient(65% 55% at 96% 6%, rgba(80, 200, 180, .3) 0%, rgba(80, 200, 180, 0) 60%), radial-gradient(60% 55% at 6% 96%, rgba(150, 130, 220, .24) 0%, rgba(150, 130, 220, 0) 60%), radial-gradient(70% 60% at 96% 96%, rgba(230, 170, 90, .24) 0%, rgba(230, 170, 90, 0) 60%), repeating-linear-gradient(90deg, transparent 0 92px, rgba(99,224,202,.14) 93px 94px), repeating-linear-gradient(0deg, transparent 0 76px, rgba(103,151,211,.12) 77px 78px), linear-gradient(90deg, rgba(30,171,145,.2), transparent 34%, rgba(67,96,181,.2) 70%, rgba(180,82,146,.1)), linear-gradient(145deg, #061517, #0a2828 47%, #17192d); }
.setup-page[data-external-theme='dark'] .console-header { background:transparent; border-color:transparent; backdrop-filter:none; -webkit-backdrop-filter:none; box-shadow:none; }
.setup-page[data-external-theme='dark'] :deep(.el-button) { color:#d8fffa; background:rgba(191,255,241,.08); border-color:rgba(208,255,248,.22); box-shadow:inset 0 1px 0 rgba(225,255,250,.18), inset 0 -1px rgba(0,0,0,.26), 0 5px 14px rgba(0,0,0,.22); }
.setup-page[data-external-theme='dark'] :deep(.el-button:hover) { color:#f4fffd; background:rgba(194,255,244,.18); border-color:rgba(218,255,250,.62); }
.setup-page[data-external-theme='dark'] :deep(.el-button--primary) { border-color:rgba(175,255,237,.54); background:linear-gradient(135deg, rgba(14,191,166,.96), rgba(22,99,157,.92)); color:#fff; }
.setup-page[data-external-theme='dark'] .console-hero { background:linear-gradient(132deg, rgba(7,55,61,.5), rgba(8,31,43,.46)) !important; border-color:rgba(217,255,249,.22) !important; box-shadow:0 0 0 1px rgba(126,250,228,.03), 0 28px 56px rgba(0,0,0,.55), inset 0 0 0 1px rgba(220,250,245,.12), inset 0 1px 0 rgba(220,250,245,.2), inset 0 -1px rgba(8,61,73,.4) !important; }
.setup-page[data-external-theme='dark'] .hero-band { background: linear-gradient(108deg, rgba(8,30,52,0) 0%, rgba(160,242,236,.36) 28%, rgba(78,176,250,.22) 48%, rgba(40,108,200,.2) 60%, rgba(150,232,242,.28) 80%, rgba(8,30,52,0) 100%), radial-gradient(48% 70% at 50% 118%, rgba(20,68,146,.34), transparent 72%); opacity:.7; }
.setup-page[data-external-theme='dark'] .hero-specular { background: radial-gradient(78% 18% at 50% -8%, rgba(232,255,251,.62) 0%, rgba(178,238,230,.18) 28%, rgba(255,255,255,0) 60%), radial-gradient(36% 14% at 24% 0%, rgba(198,244,236,.32), rgba(255,255,255,0) 64%); opacity:.6; }
.setup-page[data-external-theme='dark'] .hero-rim { background: linear-gradient(145deg, rgba(232,255,251,.62) 0%, rgba(120,216,206,.42) 22%, rgba(98,158,212,.22) 50%, rgba(186,212,232,.38) 76%, rgba(240,255,253,.6) 100%); opacity:.66; }
.setup-page[data-external-theme='dark'].webgl-glass-active .console-hero { background:transparent !important; border-color:transparent !important; box-shadow:none !important; }
.setup-page[data-external-theme='dark'] .console-hero__intro h2,
.setup-page[data-external-theme='dark'] .console-hero__head p { color:#dcf2ee !important; text-shadow:0 1px 2px rgba(0,0,0,.5); }
.setup-page[data-external-theme='dark'] .hero-guide__kicker { color: #98d5ca; }
.setup-page[data-external-theme='dark'] .hero-guide h2 { color: #f4fffd; text-shadow: 0 1px 2px rgba(0,0,0,.5); }
.setup-page[data-external-theme='dark'] .hero-tag { background: rgba(120,225,155,.18); color: #9ff4bf; border-color: rgba(120,225,155,.34); }
.setup-page[data-external-theme='dark'] .hero-guide p { color: #b6d3cd; }
.setup-page[data-external-theme='dark'] .hero-compact__copy h2 { color:#f4fffd; }
.setup-page[data-external-theme='dark'] .hero-compact__copy p { color:#a4bac3; }
.setup-page[data-external-theme='dark'] .hero-compact__chip { background:rgba(255,255,255,.05); border-color:rgba(202,255,246,.1); color:#cfeee6; }
.setup-page[data-external-theme='dark'] .hero-compact__chip[data-state='ok'] { background:rgba(52,199,154,.14); border-color:rgba(52,199,154,.24); color:#9ff4bf; }
.setup-page[data-external-theme='dark'] .hero-compact__chip[data-state='warn'] { background:rgba(230,161,58,.16); border-color:rgba(230,161,58,.24); color:#ffd18a; }
.setup-page[data-external-theme='dark'] .hero-compact__chip[data-state='info'] { background:rgba(120,158,200,.16); border-color:rgba(120,158,200,.24); color:#b7d3ff; }
.setup-page[data-external-theme='dark'] .hero-metrics { border-left-color: rgba(204,255,247,.18); }
.setup-page[data-external-theme='dark'] .metric-tile { border-color: rgba(204,255,247,.16); }
.setup-page[data-external-theme='dark'] .metric-tile span { color: #98c7bd; }
.setup-page[data-external-theme='dark'] .metric-tile strong { color: #f4fffd; }
.setup-page[data-external-theme='dark'] .metric-tile em { color: #8fb0aa; }
.setup-page[data-external-theme='dark'] .metric-tile[data-state='ok'] span,
.setup-page[data-external-theme='dark'] .metric-tile[data-state='ok'] strong { color: #9ff4bf; }
.setup-page[data-external-theme='dark'] .metric-tile[data-state='warn'] span,
.setup-page[data-external-theme='dark'] .metric-tile[data-state='warn'] strong { color: #ffd591; }
.setup-page[data-external-theme='dark'] .metric-tile[data-state='ok']::before { background: #6ee7b9; box-shadow: 0 0 6px rgba(110,231,185,.5); }
.setup-page[data-external-theme='dark'] .metric-tile[data-state='warn']::before { background: #f3b65c; box-shadow: 0 0 6px rgba(243,182,92,.5); }
.setup-page[data-external-theme='dark'] .console-card,
.setup-page[data-external-theme='dark'] .setup-provision { background:rgba(8,33,39,.48); border-color:rgba(202,255,246,.22); box-shadow:0 16px 34px rgba(0,0,0,.3), inset 0 1px rgba(225,255,250,.14); }
.setup-page[data-external-theme='dark'] .console-card--device-session { background:rgba(3,32,40,.48); border-color:rgba(202,255,246,.18); box-shadow:0 0 0 1px rgba(125,255,231,.03), 0 24px 48px rgba(0,0,0,.5), inset 0 0 0 1px rgba(220,250,245,.12), inset 0 1px 0 rgba(220,250,245,.18), inset 0 -1px rgba(5,54,68,.5); }
.setup-page[data-external-theme='dark'] .console-card--bridge { background:rgba(3,30,40,.46); border-color:rgba(202,255,246,.16); box-shadow:0 0 0 1px rgba(125,255,231,.03), 0 24px 48px rgba(0,0,0,.48), inset 0 0 0 1px rgba(220,250,245,.12), inset 0 1px 0 rgba(220,250,245,.18), inset 0 -1px rgba(5,54,68,.48); }
.setup-page[data-external-theme='dark'] .console-card__eyebrow { color:#7cf0d6; }
.setup-page[data-external-theme='dark'] .device-identity .mono,
.setup-page[data-external-theme='dark'] .model-form :deep(.el-input__wrapper),
.setup-page[data-external-theme='dark'] .model-form :deep(.el-select__wrapper) { color:var(--ink); background:rgba(0,0,0,.22); box-shadow:0 0 0 1px rgba(255,255,255,.16) inset, 0 3px 10px rgba(0,0,0,.16); }
.model-candidates { display:flex; flex-wrap:wrap; gap:6px; margin-top:6px; }
.model-chip {
  font-size: 12px;
  line-height: 1;
  padding: 6px 10px;
  border-radius: 999px;
  border: 1px solid rgba(255,255,255,.6);
  background: rgba(255,255,255,.5);
  color: var(--ink, #2c4950);
  cursor: pointer;
  transition: background .12s ease, border-color .12s ease, transform .12s ease;
  font-family: inherit;
}
.model-chip:hover { background: rgba(255,255,255,.75); border-color: rgba(255,255,255,.85); }
.model-chip.active { background: linear-gradient(180deg, rgba(58,141,184,.95), rgba(40,108,148,.95)); color: #fff; border-color: rgba(58,141,184,.6); }
.setup-page[data-external-theme='dark'] .model-chip { background: rgba(255,255,255,.08); color: #e9eef2; border-color: rgba(255,255,255,.18); }
.setup-page[data-external-theme='dark'] .model-chip:hover { background: rgba(255,255,255,.16); }


.setup-page[data-external-theme='dark'] .bridge-section__title { color:#9ed5ca; }
.setup-page[data-external-theme='dark'] .bridge-section__hint { color:#a7c2bd; }
.setup-page[data-external-theme='dark'] .bridge-divider { background:linear-gradient(90deg, transparent, rgba(202,255,246,.18) 14%, rgba(202,255,246,.18) 86%, transparent); }
.setup-page[data-external-theme='dark'] .bridge-section__actions--row { border-top-color:rgba(202,255,246,.14); }
.setup-page[data-external-theme='dark'] .console-header__eyebrow,
.setup-page[data-external-theme='dark'] .console-hero__kicker { color:#98d5ca; }
.setup-page[data-external-theme='dark'] :deep(.el-button--primary) { box-shadow:0 0 0 1px rgba(158,255,237,.12), 0 10px 20px rgba(0,0,0,.3), inset 0 1px 0 rgba(238,255,252,.32), inset 0 -1px rgba(0,25,37,.35); }
.setup-page[data-external-theme='dark'] :deep(.el-button--primary:hover) { color:#fff; background:linear-gradient(135deg, rgba(18,205,179,.98), rgba(22,111,168,.94)); }
.setup-page[data-external-theme='dark'] .console-hero::before { background:radial-gradient(280px circle at var(--glass-light-x) var(--glass-light-y), rgba(194,255,244,.38), rgba(75,229,206,.16) 30%, transparent 70%); }

.setup-page[data-external-theme='dark'] .console-hero__guide { background:linear-gradient(105deg, rgba(2,30,38,.74), rgba(5,42,49,.54)); backdrop-filter:blur(11px) saturate(1.22); -webkit-backdrop-filter:blur(11px) saturate(1.22); }
.setup-page[data-external-theme='dark'].webgl-glass-active .console-hero__guide { background:linear-gradient(105deg, rgba(2,30,38,.2), rgba(5,42,49,.08)); backdrop-filter:none; -webkit-backdrop-filter:none; }
.setup-page[data-external-theme='dark'] .console-hero :deep(.el-tag) { background:rgba(190,255,243,.1); border-color:rgba(201,255,247,.42); }
.setup-page[data-external-theme='dark'] .setup-provision { background:rgba(3,31,40,.12); border-color:rgba(202,255,246,.16); box-shadow:0 0 0 1px rgba(125,255,231,.03), 0 20px 44px rgba(0,0,0,.4), inset 0 0 0 1px rgba(220,250,245,.1), inset 0 1px 0 rgba(238,255,252,.16); }
.setup-page[data-external-theme='dark'] .console-card--device-session,
.setup-page[data-external-theme='dark'] .console-card--bridge { backdrop-filter:blur(28px) saturate(1.7) contrast(1.08) brightness(1.04); -webkit-backdrop-filter:blur(28px) saturate(1.7) contrast(1.08) brightness(1.04); }
.setup-page[data-external-theme='dark'] .console-card--device-session::before { opacity:.84; }
.setup-page[data-external-theme='dark'] .console-card--bridge::before { opacity:.74; }
.setup-page[data-external-theme='dark'] .device-mode-chip { background: rgba(255, 255, 255, .05); color: #c4dad4; border-color: rgba(204, 255, 247, .18); }
.setup-page[data-external-theme='dark'] .device-mode-chip[data-state='on'] { background: rgba(120, 225, 155, .16); color: #9ff4bf; border-color: rgba(120, 225, 155, .36); }
.setup-page[data-external-theme='dark'] .device-mode-chip[data-state='info'] { background: rgba(120, 158, 200, .16); color: #b5d2f1; border-color: rgba(120, 158, 200, .32); }
.setup-page[data-external-theme='dark'] .device-mode-chip[data-state='warn'] { background: rgba(230, 161, 58, .16); color: #ffd089; border-color: rgba(230, 161, 58, .3); }

/* Dark theme equivalents for the new layout pieces. */
.setup-page[data-external-theme='dark'] .console-card--model { background:rgba(3,30,40,.46) !important; border-color:rgba(202,255,246,.16); box-shadow:0 0 0 1px rgba(125,255,231,.03), 0 24px 48px rgba(0,0,0,.48), inset 0 0 0 1px rgba(220,250,245,.12), inset 0 1px 0 rgba(220,250,245,.18), inset 0 -1px rgba(5,54,68,.48); }
.setup-page[data-external-theme='dark'] .console-card--model::before { opacity:.74; }
.setup-page[data-external-theme='dark'] .console-card--bridge,
.setup-page[data-external-theme='dark'] .console-card--model { backdrop-filter:blur(28px) saturate(1.7) contrast(1.08) brightness(1.04); -webkit-backdrop-filter:blur(28px) saturate(1.7) contrast(1.08) brightness(1.04); }
.setup-page[data-external-theme='dark'] .transport-hint { color:#9eb6b1; }

.setup-page[data-external-theme='light'] {
  /* Same glass-style vocabulary as the base, just a touch warmer and crisper
     so an external "light" theme still reads as a brighter plane. */
  --ink: #17313b;
  --muted: #5e7580;
  --line: rgba(255, 255, 255, .5);
  --paper: rgba(255, 255, 255, .62);
  --soft: rgba(239, 247, 248, .72);
  --accent: #087b75;
  color: var(--ink);
  background:
    radial-gradient(60% 50% at 4% 6%, rgba(255, 188, 165, .44) 0%, rgba(255, 188, 165, 0) 62%),
    radial-gradient(56% 50% at 96% 4%, rgba(140, 218, 208, .42) 0%, rgba(140, 218, 208, 0) 62%),
    radial-gradient(52% 48% at 6% 96%, rgba(192, 178, 232, .34) 0%, rgba(192, 178, 232, 0) 62%),
    radial-gradient(60% 54% at 96% 96%, rgba(255, 210, 145, .36) 0%, rgba(255, 210, 145, 0) 62%),
    linear-gradient(180deg, #f1f4f9 0%, #eceff4 45%, #e3e7ee 100%);
  border-color: rgba(255,255,255,.5);
}

.setup-page[data-external-theme='light']::before,
.setup-page[data-external-theme='light']::after { display:block; }
.setup-page[data-external-theme='light'] .console-header { background:transparent; border-color:transparent; box-shadow:none; }
.setup-page[data-external-theme='light'] :deep(.el-button) { color:#294954; background:rgba(255,255,255,.48); border-color:rgba(255,255,255,.92); }
.setup-page[data-external-theme='light'] .console-hero { background:rgba(255,255,255,.48); border-color:rgba(255,255,255,.48); box-shadow:0 24px 52px rgba(45,69,84,.16), inset 0 0 0 1px rgba(255,255,255,.26), inset 0 1px 0 rgba(255,255,255,.4), inset 0 -1px rgba(72,106,119,.12); }
.setup-page[data-external-theme='light'].webgl-glass-active .console-hero { background:transparent; border-color:transparent; box-shadow:none; }
.setup-page[data-external-theme='light'] .console-hero__guide { background:rgba(255,255,255,.18); }
.setup-page[data-external-theme='light'].webgl-glass-active .console-hero__guide { background:rgba(255,255,255,.07); }
.setup-page[data-external-theme='light'] .console-hero__intro h2 { color:#17313b; text-shadow:0 1px rgba(255,255,255,.68); }
.setup-page[data-external-theme='light'] .console-hero__head p { color:#365560; }
.setup-page[data-external-theme='light'] .hero-guide h2 { color: #17313b; }
.setup-page[data-external-theme='light'] .hero-guide p { color: #365560; }
.setup-page[data-external-theme='light'] .hero-metrics { border-left-color: rgba(118,138,148,.22); }
.setup-page[data-external-theme='light'] .metric-tile { border-color: rgba(118,138,148,.22); }
.setup-page[data-external-theme='light'] .metric-tile span { color: #4a626a; }
.setup-page[data-external-theme='light'] .metric-tile strong { color: #17313b; }
.setup-page[data-external-theme='light'] .metric-tile em { color: #5e7580; }
.setup-page[data-external-theme='light'] .console-card,
.setup-page[data-external-theme='light'] .setup-provision { background:rgba(255,255,255,.6); border-color:rgba(255,255,255,.5); box-shadow:0 16px 34px rgba(52,79,88,.1), inset 0 0 0 1px rgba(255,255,255,.22), inset 0 1px 0 rgba(255,255,255,.4); }
.setup-page[data-external-theme='light'] .console-card--bridge { background:linear-gradient(142deg, rgba(255,255,255,.26), transparent 42%), rgba(255,255,255,.6); }
/* 体感感应：主视觉改为竖向电池，少文字、强态势，一眼知道压力正在涨还是危险。 */
.sensor-rail{display:grid;grid-template-columns:minmax(150px,.42fr) minmax(0,1fr);align-items:center;gap:var(--s-3);padding:var(--s-3) var(--s-4);border:1px solid rgba(120,140,160,.22);border-radius:16px;background:linear-gradient(118deg,rgba(52,199,154,.12),rgba(255,255,255,.34) 50%,rgba(34,96,164,.08)),rgba(255,255,255,.48);box-shadow:inset 0 0 0 1px rgba(255,255,255,.34),0 6px 16px rgba(45,69,84,.08);grid-template-areas:"main visuals" "scale scale"}
.sensor-rail__main{grid-area:main;display:flex;align-items:center;gap:var(--s-2);min-width:0}
.sensor-rail .status-dot{width:8px;height:8px;border-radius:50%;display:inline-block;flex-shrink:0}.sensor-rail .status-dot.online{background:#34c79a;box-shadow:0 0 6px rgba(52,199,154,.6)}.sensor-rail .status-dot.offline{background:#cc4444}
.sensor-rail__title{font-size:var(--t-title-sm);font-weight:var(--fw-title);color:var(--ink);white-space:nowrap}
.sensor-rail__id{font-size:var(--t-eyebrow);color:#1f4d7a;background:rgba(174,198,240,.18);border:1px solid rgba(120,158,200,.28);padding:var(--s-1) var(--s-2);border-radius:999px}.sensor-rail__id--idle{color:#6a8086;background:rgba(255,255,255,.4);border-color:rgba(120,140,160,.22)}
.sensor-rail__visuals{grid-area:visuals;display:grid;grid-template-columns:repeat(2,minmax(170px,1fr)) minmax(136px,.65fr);gap:10px;align-items:stretch;min-width:0}
.sensor-battery-card{display:grid;grid-template-columns:50px minmax(0,1fr);align-items:center;gap:12px;min-width:0;min-height:104px;padding:10px 12px;border-radius:16px;border:1px solid rgba(120,140,160,.15);background:linear-gradient(135deg,rgba(255,255,255,.58),rgba(255,255,255,.34)),rgba(255,255,255,.42);box-shadow:inset 0 1px 0 rgba(255,255,255,.62)}
.sensor-battery-card__gauge{position:relative;display:flex;flex-direction:column;align-items:center;justify-content:flex-end;width:48px;height:92px;filter:drop-shadow(0 8px 14px rgba(45,69,84,.12))}
.sensor-battery-card__cap{width:18px;height:5px;margin-bottom:3px;border-radius:4px 4px 1px 1px;background:rgba(31,77,122,.46);box-shadow:inset 0 1px rgba(255,255,255,.45)}
.sensor-battery-card__shell{position:relative;display:block;width:38px;height:82px;border:2px solid rgba(31,77,122,.42);border-radius:9px;background:linear-gradient(180deg,rgba(255,255,255,.72),rgba(255,255,255,.28));overflow:hidden;box-shadow:inset 0 0 0 1px rgba(255,255,255,.5),inset 0 -12px 18px rgba(31,77,122,.08)}
.sensor-battery-card__ticks{position:absolute;inset:6px 5px;background:repeating-linear-gradient(to top,rgba(31,77,122,.13) 0,rgba(31,77,122,.13) 1px,transparent 1px,transparent 13px);z-index:2;pointer-events:none}
.sensor-battery-card__fill{position:absolute;left:4px;right:4px;bottom:4px;min-height:3px;border-radius:5px;background:linear-gradient(180deg,#74f6cf,#1dbd8f);box-shadow:0 0 18px rgba(52,199,154,.34);transition:height .18s linear,background .18s ease,box-shadow .18s ease}
.sensor-battery-card[data-tone="warn"] .sensor-battery-card__fill{background:linear-gradient(180deg,#ffe08a,#e6a13a);box-shadow:0 0 18px rgba(230,161,58,.34)}
.sensor-battery-card[data-tone="danger"]{border-color:rgba(220,90,96,.24);background:linear-gradient(135deg,rgba(255,245,245,.74),rgba(255,255,255,.38)),rgba(255,242,242,.42)}
.sensor-battery-card[data-tone="danger"] .sensor-battery-card__fill{background:linear-gradient(180deg,#ff8a92,#c8324b);box-shadow:0 0 22px rgba(220,90,96,.42)}
.sensor-battery-card[data-tone="idle"] .sensor-battery-card__fill{background:#94a5aa;box-shadow:none;opacity:.42}
.sensor-battery-card[data-active="true"] .sensor-battery-card__shell{animation:sensorBatteryWake 1.6s ease-in-out infinite}
.sensor-battery-card__copy{display:flex;flex-direction:column;gap:4px;min-width:0}
.sensor-battery-card__copy span{font-size:10px;font-weight:var(--fw-title);letter-spacing:.16em;text-transform:uppercase;color:var(--accent)}
.sensor-battery-card__copy strong{color:var(--ink);font-size:clamp(26px,3.3vw,38px);line-height:1;font-weight:800;font-variant-numeric:tabular-nums}
.sensor-battery-card__copy em{font-style:normal;color:var(--muted);font-size:11px;line-height:1.35;font-variant-numeric:tabular-nums;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
.sensor-rail__tempo{display:flex;flex-direction:column;justify-content:center;gap:4px;min-width:0;min-height:104px;padding:10px 12px;border-radius:16px;border:1px solid rgba(120,140,160,.14);background:rgba(255,255,255,.34)}
.sensor-rail__tempo span{font-size:10px;font-weight:var(--fw-title);letter-spacing:.16em;text-transform:uppercase;color:var(--accent)}
.sensor-rail__tempo strong{font-size:18px;color:var(--ink);font-variant-numeric:tabular-nums}
.sensor-rail__tempo em{font-style:normal;font-size:11px;line-height:1.35;color:var(--muted)}
.sensor-rail[data-tone="danger"]{border-color:rgba(220,90,96,.4);background:linear-gradient(118deg,rgba(220,90,96,.12),rgba(255,255,255,.32) 50%,rgba(220,90,96,.08)),rgba(255,250,250,.5)}
.sensor-rail__spark{display:block;width:100%;height:22px;margin-top:var(--s-1);opacity:.85}.sensor-rail__spark--sp{fill:none;stroke:#34c79a;stroke-width:1.2}.sensor-rail__spark--tt{fill:none;stroke:#2260a4;stroke-width:1.2}
/* 暗色主题跟随顶部 HUD 的玻璃质感 */
.setup-page[data-external-theme="dark"] .sensor-rail{background:linear-gradient(118deg,rgba(52,199,154,.12),rgba(8,24,30,.42) 50%,rgba(34,96,164,.12)),rgba(8,24,30,.42);border-color:rgba(202,255,246,.18);box-shadow:inset 0 0 0 1px rgba(202,255,246,.12),0 6px 16px rgba(0,0,0,.28)}.setup-page[data-external-theme="dark"] .sensor-rail__title{color:#f4fffd}.setup-page[data-external-theme="dark"] .sensor-rail__id{background:rgba(174,198,240,.16);color:#9cc0ff}.setup-page[data-external-theme="dark"] .sensor-battery-card,.setup-page[data-external-theme="dark"] .sensor-rail__tempo{background:rgba(255,255,255,.05);border-color:rgba(202,255,246,.1);box-shadow:inset 0 1px 0 rgba(202,255,246,.06)}.setup-page[data-external-theme="dark"] .sensor-battery-card__copy strong,.setup-page[data-external-theme="dark"] .sensor-rail__tempo strong{color:#f4fffd}.setup-page[data-external-theme="dark"] .sensor-battery-card__copy em,.setup-page[data-external-theme="dark"] .sensor-rail__tempo em{color:#9bb1b7}.setup-page[data-external-theme="dark"] .sensor-battery-card__shell{border-color:rgba(202,255,246,.28);background:linear-gradient(180deg,rgba(255,255,255,.1),rgba(255,255,255,.03))}
@media (max-width: 1120px) {
  .sensor-rail{grid-template-columns:1fr;grid-template-areas:"main" "visuals" "scale"}
  .sensor-rail__visuals{grid-template-columns:repeat(2,minmax(150px,1fr))}
  .sensor-rail__tempo{grid-column:1 / -1;min-height:72px}
}
@media (max-width: 620px) {
  .sensor-rail__visuals{grid-template-columns:1fr}
  .sensor-battery-card{min-height:96px}
}
@keyframes sensorBatteryWake{0%,100%{box-shadow:inset 0 0 0 1px rgba(255,255,255,.5),inset 0 -12px 18px rgba(31,77,122,.08)}50%{box-shadow:inset 0 0 0 1px rgba(255,255,255,.72),0 0 18px rgba(52,199,154,.18)}}
@keyframes sensorbeat{0%,100%{transform:scale(1)}50%{transform:scale(1.5)}}
/* 小念安全上限 —— 复用玻璃卡片质感 + device-mode-chip 标签 */
.ceiling-rail{display:grid;grid-template-columns:minmax(0,1fr) minmax(0,1.6fr) auto;align-items:center;gap:var(--s-3);padding:var(--s-3) var(--s-4);border:1px solid rgba(120,140,160,.22);border-radius:14px;background:linear-gradient(118deg,rgba(255,180,150,.12),rgba(255,255,255,.34) 50%,rgba(108,78,201,.08)),rgba(255,255,255,.48);box-shadow:inset 0 0 0 1px rgba(255,255,255,.34),0 6px 16px rgba(45,69,84,.08)}
.ceiling-rail[data-tone="warn"]{background:linear-gradient(118deg,rgba(230,161,58,.12),rgba(255,255,255,.34) 50%,rgba(108,78,201,.08)),rgba(255,255,255,.48)}.ceiling-rail[data-tone="danger"]{border-color:rgba(220,90,96,.4);background:linear-gradient(118deg,rgba(220,90,96,.12),rgba(255,255,255,.32) 50%,rgba(220,90,96,.08)),rgba(255,250,250,.5)}
.ceiling-rail[data-open="true"]{grid-template-columns:1fr}.ceiling-rail[data-open="true"] .ceiling-rail__main,.ceiling-rail[data-open="true"] .ceiling-rail__actions{grid-column:1}.ceiling-rail[data-open="true"] .ceiling-rail__meta{grid-column:1;margin-top:var(--s-2)}
.ceiling-rail__main{display:flex;flex-direction:column;min-width:0}.ceiling-rail__title{font-size:var(--t-title-sm);font-weight:var(--fw-title);color:var(--ink);cursor:pointer;user-select:none}.ceiling-rail__id{font-size:var(--t-eyebrow);color:var(--muted);margin-top:2px}
.ceiling-rail__meta{display:flex;flex-wrap:wrap;gap:var(--s-2);min-width:0}.ceiling-rail__meta .device-mode-chip{cursor:pointer}.ceiling-rail__meta .device-mode-chip strong{font-variant-numeric:tabular-nums}.ceiling-rail__actions{display:flex;gap:var(--s-2);flex-shrink:0}
.ceiling-rail__toggle{border:1px solid rgba(120,140,160,.22);background:rgba(255,255,255,.45);color:#2f4855;border-radius:8px;padding:var(--s-1) var(--s-3);font-size:var(--t-eyebrow);cursor:pointer}.ceiling-rail__toggle:hover{background:rgba(8,123,117,.08)}
.ceiling-rail__save{border:1px solid rgba(8,123,117,.3);background:rgba(52,199,154,.16);color:#0b6b53;border-radius:8px;padding:var(--s-1) var(--s-3);font-size:var(--t-eyebrow);cursor:pointer}.ceiling-rail__save:disabled{opacity:.5;cursor:not-allowed}
/* 超出绿色安全区的封顶值：把 chip 渲染成琥珀/红，一眼看出调猛了 */
.device-mode-chip[data-valtone="warn"]{background:rgba(230,161,58,.22)!important;color:#8a5a18!important;border-color:rgba(230,161,58,.4)!important}.device-mode-chip[data-valtone="warn"] .device-mode-chip__dot{background:#e6a13a;box-shadow:0 0 6px rgba(230,161,58,.6)}
.device-mode-chip[data-valtone="danger"]{background:rgba(220,90,96,.2)!important;color:#9b2a2a!important;border-color:rgba(220,90,96,.4)!important}.device-mode-chip[data-valtone="danger"] .device-mode-chip__dot{background:#dc5a60;box-shadow:0 0 6px rgba(220,90,96,.6)}
/* 电击 chip 用紫调子区分能力色，仍保留绿/琥珀/红的强度语义 */
.ceiling-rail__chip--shock{background:rgba(176,106,214,.14)!important;color:#5b3a86!important;border-color:rgba(150,90,200,.28)!important}.ceiling-rail__chip--shock .device-mode-chip__dot[data-cap="shock"]{background:#b06ad6;box-shadow:0 0 6px rgba(176,106,214,.66)}
.ceiling-rail__chip--shock[data-valtone="warn"]{background:rgba(230,161,58,.22)!important;color:#8a5a18!important;border-color:rgba(230,161,58,.4)!important}.ceiling-rail__chip--shock[data-valtone="danger"]{background:rgba(220,90,96,.2)!important;color:#9b2a2a!important;border-color:rgba(220,90,96,.4)!important}
/* 展开后的调节面板：紧凑、贴卡片底 */
.ceiling-drop{grid-column:1;margin-top:var(--s-2);padding:var(--s-3);border-radius:12px;background:rgba(255,255,255,.42);border:1px solid rgba(120,140,160,.18);display:flex;flex-wrap:wrap;gap:var(--s-3)}.ceiling-drop__col{flex:1 1 200px;display:flex;align-items:center;gap:var(--s-2)}
.ceiling-drop__label{font-size:var(--t-eyebrow);color:#2f4855;width:120px;flex-shrink:0;font-variant-numeric:tabular-nums}.ceiling-drop__slider{flex:1;accent-color:#34c79a}.ceiling-drop__slider--shock{accent-color:#b06ad6}
.ceiling-drop__col--nums{flex:1 1 100%}.ceiling-drop__field{display:inline-flex;align-items:center;gap:var(--s-1);font-size:var(--t-eyebrow);color:#2f4855;margin-right:var(--s-3)}.ceiling-drop__num{width:82px;background:rgba(255,255,255,.6);border:1px solid rgba(120,140,160,.22);color:var(--ink);border-radius:8px;padding:var(--s-1) var(--s-2);font-size:var(--t-eyebrow);font-variant-numeric:tabular-nums}.ceiling-drop__reset{margin-left:auto;background:rgba(255,255,255,.45);border:1px solid rgba(120,140,160,.22);color:#2f4855;border-radius:8px;padding:var(--s-1) var(--s-3);font-size:var(--t-eyebrow);cursor:pointer}
.ceiling-drop__note{flex:1 1 100%;margin:var(--s-1) 0 0;font-size:var(--t-caption);color:var(--muted);line-height:var(--lh-body)}
.ceiling-drop-enter-active,.ceiling-drop-leave-active{transition:opacity .18s,transform .18s}.ceiling-drop-enter-from,.ceiling-drop-leave-to{opacity:0;transform:translateY(-4px)}
/* 暗色主题跟随顶部 HUD 的玻璃质感 */
.setup-page[data-external-theme="dark"] .ceiling-rail{background:linear-gradient(118deg,rgba(8,123,117,.12),rgba(8,24,30,.42) 50%,rgba(108,78,201,.12)),rgba(8,24,30,.42);border-color:rgba(202,255,246,.18);box-shadow:inset 0 0 0 1px rgba(202,255,246,.12),0 6px 16px rgba(0,0,0,.28)}.setup-page[data-external-theme="dark"] .ceiling-rail__title,.setup-page[data-external-theme="dark"] .ceiling-rail__id{color:#f4fffd}.setup-page[data-external-theme="dark"] .ceiling-rail__id{color:#9bb1b7}.setup-page[data-external-theme="dark"] .ceiling-drop{background:rgba(8,24,30,.42);border-color:rgba(202,255,246,.12)}.setup-page[data-external-theme="dark"] .ceiling-drop__label,.setup-page[data-external-theme="dark"] .ceiling-drop__field,.setup-page[data-external-theme="dark"] .ceiling-rail__toggle{color:#cfeee6}.setup-page[data-external-theme="dark"] .ceiling-drop__num{background:rgba(8,24,30,.6);color:#f4fffd}
/* 安全上限标尺 */
.ai-ceiling__ruler{position:relative;height:18px;margin:-2px 0 10px}.ai-ceiling__ruler-track{position:absolute;left:0;right:0;top:9px;height:2px;border-radius:2px;background:linear-gradient(90deg,#3a7,#d8a23a 50%,#c8324b)}
.ai-ceiling__ruler-mark{position:absolute;top:0;transform:translateX(-50%);font-size:10px;color:#aab;white-space:nowrap;padding-top:14px}.ai-ceiling__ruler-mark--start{color:#6cb46c}.ai-ceiling__ruler-mark--mid{color:#cba84a}.ai-ceiling__ruler-mark--end{color:#cc5b66}
.ai-ceiling__ruler-mark:not(.ai-ceiling__ruler-mark--start):not(.ai-ceiling__ruler-mark--mid):not(.ai-ceiling__ruler-mark--end){transform:translateX(-50%) translateY(-4px);padding-top:0;font-weight:600;color:#fff}
.ai-ceiling__ruler-mark--cur{transform:translateX(-50%) translateY(-7px);padding-top:0;font-weight:700;color:#fff;font-size:11px}
/* 玩法运行卡：做成一块有状态、有节奏的控制舱，而不是一条细蓝框。 */
.play-running{
  position:relative;
  margin:10px 0 8px;
  padding:16px;
  border-radius:20px;
  overflow:hidden;
  background:
    radial-gradient(circle at top right, rgba(45, 140, 255, .18), transparent 34%),
    radial-gradient(circle at bottom left, rgba(52, 199, 154, .14), transparent 32%),
    linear-gradient(145deg, rgba(255,255,255,.82), rgba(227,240,246,.78) 45%, rgba(209,225,255,.68));
  border:1px solid rgba(104, 136, 178, .22);
  box-shadow:
    0 18px 42px rgba(31, 67, 93, .14),
    inset 0 1px 0 rgba(255,255,255,.72),
    inset 0 -1px 0 rgba(108, 140, 170, .08);
}
.play-running::after{
  content:'';
  position:absolute;
  inset:auto -8% -44% 38%;
  height:150px;
  background:radial-gradient(circle, rgba(62, 134, 255, .22), transparent 68%);
  pointer-events:none;
}
.play-running > *{position:relative;z-index:1}
.play-running__hero{display:flex;align-items:flex-start;justify-content:space-between;gap:14px}
.play-running__identity{display:flex;align-items:center;gap:12px;min-width:0}
.play-running__titleblock{display:flex;flex-direction:column;gap:2px;min-width:0}
.play-running__eyebrow{font-size:11px;letter-spacing:.16em;text-transform:uppercase;color:#567183}
.play-running__title{font-size:19px;line-height:1.15;font-weight:700;color:#12344b;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
.play-running__actions{display:flex;align-items:center;gap:10px;flex-wrap:wrap;justify-content:flex-end}
.play-running__mode-row{display:flex;flex-wrap:wrap;gap:6px;margin-top:10px}
.play-running__mode-chip{display:inline-flex;align-items:center;min-height:26px;padding:0 10px;border-radius:999px;border:1px solid rgba(120,140,160,.16);background:rgba(255,255,255,.48);color:#456273;font-size:11px;letter-spacing:.04em;font-variant-numeric:tabular-nums}
.play-running__mode-chip--owner{border-color:rgba(52,199,154,.26);background:rgba(52,199,154,.14);color:#0b6b53;font-weight:700}
.play-running__mode-chip--accent[data-tone='info']{border-color:rgba(45,140,255,.18);background:rgba(45,140,255,.08);color:#1f4d7a}
.play-running__mode-chip--accent[data-tone='warn']{border-color:rgba(230,161,58,.22);background:rgba(230,161,58,.12);color:#8a5a18}
.play-running__mode-chip--accent[data-tone='danger']{border-color:rgba(220,90,96,.24);background:rgba(220,90,96,.12);color:#9b2a2a}
.play-running__ownership{display:grid;grid-template-columns:repeat(3,minmax(0,1fr));gap:10px;margin-top:12px;padding:10px;border-radius:18px;background:linear-gradient(118deg,rgba(18,52,75,.06),rgba(255,255,255,.36));border:1px solid rgba(120,140,160,.14)}
.play-running__ownership span{display:flex;align-items:center;justify-content:space-between;gap:8px;min-width:0;padding:8px 10px;border-radius:14px;background:rgba(255,255,255,.44);border:1px solid rgba(120,140,160,.12)}
.play-running__ownership strong{font-size:10px;letter-spacing:.14em;text-transform:uppercase;color:#647f8d;white-space:nowrap}
.play-running__ownership em{font-style:normal;font-size:12px;color:#14364e;font-weight:700;text-align:right;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
.play-running__route-legend{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:10px;margin-top:10px}
.play-running__route-card{position:relative;display:flex;flex-direction:column;gap:5px;min-width:0;padding:12px 14px 12px 16px;border-radius:16px;background:rgba(255,255,255,.38);border:1px solid rgba(120,140,160,.14);overflow:hidden}
.play-running__route-card::before{content:'';position:absolute;left:0;top:10px;bottom:10px;width:3px;border-radius:999px;background:rgba(120,140,160,.26)}
.play-running__route-card[data-active="true"]{background:linear-gradient(125deg,rgba(52,199,154,.16),rgba(45,140,255,.08));border-color:rgba(52,199,154,.24);box-shadow:inset 0 1px 0 rgba(255,255,255,.5)}
.play-running__route-card[data-active="true"]::before{background:linear-gradient(180deg,#34c79a,#2d8cff);box-shadow:0 0 10px rgba(52,199,154,.28)}
.play-running__route-card strong{font-size:11px;letter-spacing:.1em;text-transform:uppercase;color:#17456b}
.play-running__route-card em{font-style:normal;font-size:11px;line-height:1.45;color:#5f7888}
.play-running__loop{padding:5px 10px;border-radius:999px;background:rgba(255,122,89,.14);border:1px solid rgba(255,122,89,.22);color:#b75a2b;font-size:11px;letter-spacing:.08em;text-transform:uppercase}
.play-running__dot{width:12px;height:12px;border-radius:50%;background:linear-gradient(180deg,#5cc5ff,#2d8cff);box-shadow:0 0 0 4px rgba(45,140,255,.12),0 0 16px rgba(45,140,255,.38);animation:sensorbeat 1.1s ease-in-out infinite;flex-shrink:0}
.play-running__stop{background:rgba(187,58,73,.08);border:1px solid rgba(187,58,73,.22);color:#a23446;border-radius:999px;padding:8px 14px;font-size:12px;font-weight:600;letter-spacing:.04em;cursor:pointer;transition:background .18s ease,border-color .18s ease,transform .18s ease}
.play-running__stop:hover{background:rgba(187,58,73,.14);border-color:rgba(187,58,73,.3);transform:translateY(-1px)}
.play-running__stats{display:grid;grid-template-columns:repeat(auto-fit,minmax(132px,1fr));gap:8px;margin-top:10px}
.play-running__stat{display:flex;flex-direction:column;gap:3px;padding:9px 11px;border-radius:14px;background:rgba(255,255,255,.46);border:1px solid rgba(120,140,160,.14);box-shadow:inset 0 1px 0 rgba(255,255,255,.62)}
.play-running__stat-label{font-size:11px;letter-spacing:.12em;text-transform:uppercase;color:#647f8d}
.play-running__stat-value{font-size:16px;line-height:1.1;color:#16364c;font-variant-numeric:tabular-nums}
.play-running__stat-note{font-size:11px;color:#6f8796}
.play-running__meter{margin-top:10px;padding:10px 12px;border-radius:16px;background:rgba(15, 48, 71, .06);border:1px solid rgba(90, 128, 164, .12)}
.play-running__bar-head{display:flex;align-items:center;justify-content:space-between;gap:12px;margin-bottom:10px;font-size:12px;color:#5d7889}
.play-running__bar-head strong{font-size:17px;color:#14364e;font-variant-numeric:tabular-nums}
.play-running__bar{position:relative;height:12px;border-radius:999px;background:rgba(255,255,255,.7);overflow:hidden;box-shadow:inset 0 1px 3px rgba(29,52,72,.08)}
.play-running__fill{position:absolute;left:0;top:0;bottom:0;width:0%;border-radius:999px;background:linear-gradient(90deg,#34c79a 0%,#2d8cff 54%,#7c5cff 100%);box-shadow:0 0 18px rgba(45,140,255,.28);transition:width .32s ease}
.play-running__meta{margin-top:8px;font-size:11px;line-height:1.4;color:#69808f}
.play-running__statusline{display:flex;align-items:center;justify-content:space-between;gap:12px;margin-top:10px;padding:9px 11px;border-radius:14px;background:rgba(255,255,255,.44);border:1px solid rgba(120,140,160,.14);color:#456273;font-size:11px;line-height:1.35;font-variant-numeric:tabular-nums}
.play-running__statusline strong{min-width:0;overflow:hidden;text-overflow:ellipsis;white-space:nowrap;color:#14364e;font-size:12px}
.play-running__statusline span{flex-shrink:0;color:#5f7888}
.play-running__statusline[data-tone="warn"]{background:rgba(230,161,58,.12);border-color:rgba(230,161,58,.22)}
.play-running__statusline[data-tone="warn"] strong,.play-running__statusline[data-tone="warn"] span{color:#8a5a18}
.play-running__statusline[data-tone="danger"]{background:rgba(220,90,96,.12);border-color:rgba(220,90,96,.22)}
.play-running__statusline[data-tone="danger"] strong,.play-running__statusline[data-tone="danger"] span{color:#9b2a2a}
.play-running__diagnostics{display:flex;flex-wrap:wrap;gap:6px;margin-top:10px}
.play-running__diag{display:inline-flex;align-items:center;padding:6px 10px;border-radius:999px;background:rgba(255,255,255,.42);border:1px solid rgba(120,140,160,.16);font-size:11px;line-height:1;color:#456273;font-variant-numeric:tabular-nums}
.play-running__diag[data-tone="warn"]{background:rgba(230,161,58,.14);border-color:rgba(230,161,58,.22);color:#8a5a18}
.play-running__diag[data-tone="danger"]{background:rgba(220,90,96,.14);border-color:rgba(220,90,96,.22);color:#9b2a2a}
.play-running__stop-map{margin-top:14px;padding:14px 16px;border-radius:20px;background:linear-gradient(145deg,rgba(255,255,255,.54),rgba(232,242,248,.38));border:1px solid rgba(120,140,160,.16);box-shadow:inset 0 1px 0 rgba(255,255,255,.58)}
.play-running__stop-map[data-tone="warn"]{background:linear-gradient(145deg,rgba(255,246,222,.62),rgba(255,255,255,.36));border-color:rgba(230,161,58,.22)}
.play-running__stop-map[data-tone="danger"]{background:linear-gradient(145deg,rgba(255,232,235,.66),rgba(255,255,255,.36));border-color:rgba(220,90,96,.24)}
.play-running__stop-map-head{display:flex;align-items:flex-start;justify-content:space-between;gap:14px;margin-bottom:12px}
.play-running__stop-map-head div{display:flex;flex-direction:column;gap:2px;min-width:0}
.play-running__stop-map-head span{font-size:11px;letter-spacing:.14em;text-transform:uppercase;color:#647f8d}
.play-running__stop-map-head strong{font-size:24px;line-height:1;color:#12344b;font-variant-numeric:tabular-nums}
.play-running__stop-map-head small{max-width:520px;text-align:right;color:#6f8796;font-size:11px;line-height:1.45;font-variant-numeric:tabular-nums}
.play-running__stop-track{position:relative;height:16px;border-radius:999px;background:rgba(255,255,255,.66);box-shadow:inset 0 1px 3px rgba(29,52,72,.1);overflow:visible}
.play-running__stop-current{position:absolute;left:0;top:0;bottom:0;border-radius:inherit;background:linear-gradient(90deg,#34c79a,#2d8cff);box-shadow:0 0 18px rgba(45,140,255,.2);transition:width .28s ease,background .2s ease}
.play-running__stop-current[data-tone="warn"]{background:linear-gradient(90deg,#f0b23a,#f97316)}
.play-running__stop-current[data-tone="danger"]{background:linear-gradient(90deg,#ff6d73,#dc5a60)}
.play-running__stop-baseline,.play-running__stop-marker{position:absolute;top:-5px;width:2px;height:26px;border-radius:999px;transform:translateX(-50%);z-index:2}
.play-running__stop-baseline{background:#34c79a;box-shadow:0 0 0 3px rgba(255,255,255,.62),0 0 10px rgba(52,199,154,.2)}
.play-running__stop-baseline::after{content:'本';position:absolute;left:50%;bottom:-17px;transform:translateX(-50%);font-size:10px;color:#0b6b53;font-weight:700}
.play-running__stop-marker{background:#1f4d7a;box-shadow:0 0 0 3px rgba(255,255,255,.66),0 0 14px rgba(31,77,122,.22)}
.play-running__stop-marker::after{content:'停';position:absolute;left:50%;top:-17px;transform:translateX(-50%);font-size:10px;color:currentColor;font-weight:800}
.play-running__stop-marker[data-tone="warn"]{background:#b45309;color:#b45309}
.play-running__stop-marker[data-tone="danger"]{background:#b91c1c;color:#b91c1c}
.play-running__stop-marker[data-overflow="true"]{right:0;box-shadow:0 0 0 3px rgba(255,255,255,.66),0 0 0 7px rgba(220,90,96,.12)}
.play-running__stop-axis{display:flex;align-items:center;justify-content:space-between;margin-top:8px;padding:0 2px;font-size:10px;letter-spacing:.08em;text-transform:uppercase;color:#7a929f;font-variant-numeric:tabular-nums}
.play-running__stop-legend{display:flex;align-items:center;justify-content:space-between;gap:10px;margin-top:16px;font-size:11px;color:#456273;font-variant-numeric:tabular-nums;flex-wrap:wrap}
.play-running__stop-legend span{display:inline-flex;align-items:center;min-height:24px;padding:0 9px;border-radius:999px;background:rgba(255,255,255,.46);border:1px solid rgba(120,140,160,.14)}
.play-running__stop-legend span[data-tone="warn"]{background:rgba(230,161,58,.14);border-color:rgba(230,161,58,.22);color:#8a5a18}
.play-running__stop-legend span[data-tone="danger"]{background:rgba(220,90,96,.14);border-color:rgba(220,90,96,.22);color:#9b2a2a}
.play-running__threshold-explain{display:grid;grid-template-columns:auto minmax(0,1fr) auto;align-items:center;gap:8px;margin-top:2px;padding:8px 10px;border-radius:12px;background:rgba(255,178,75,.1);border:1px solid rgba(255,178,75,.2);color:#8a5a18;font-size:11px;font-variant-numeric:tabular-nums}
.play-running__threshold-explain span{display:inline-flex;align-items:center;gap:6px;min-width:0;white-space:nowrap}
.play-running__threshold-explain span:nth-child(2){justify-content:center;overflow:hidden;text-overflow:ellipsis;color:#634516}
.play-running__threshold-explain strong{font-size:10px;letter-spacing:.12em;text-transform:uppercase}
.play-running__threshold-explain[data-tone="ok"]{background:rgba(52,199,154,.11);border-color:rgba(52,199,154,.2);color:#0b6b53}
.play-running__threshold-explain[data-tone="danger"]{background:rgba(220,90,96,.12);border-color:rgba(220,90,96,.22);color:#9b2a2a}
@media (max-width: 920px){
  .play-running__stats{grid-template-columns:repeat(2,minmax(0,1fr))}
  .play-running__ownership{grid-template-columns:1fr}
}
@media (max-width: 720px){
  .play-running{padding:16px}
  .play-running__hero{flex-direction:column;align-items:stretch}
  .play-running__actions{justify-content:flex-start}
  .play-running__title{white-space:normal}
  .play-running__stats,.play-running__tunables{grid-template-columns:1fr}
  .play-running__ownership span{align-items:flex-start;flex-direction:column}
  .play-running__ownership em{text-align:left;white-space:normal}
  .play-running__route-legend{grid-template-columns:1fr}
  .play-running__threshold-explain{grid-template-columns:1fr}
  .play-running__threshold-explain span:nth-child(2){justify-content:flex-start}
  .play-running__statusline{align-items:flex-start;flex-direction:column}
  .play-running__statusline strong{white-space:normal}
}
.setup-page[data-external-theme="dark"] .play-running{
  background:
    radial-gradient(circle at top right, rgba(45,140,255,.18), transparent 34%),
    radial-gradient(circle at bottom left, rgba(52,199,154,.12), transparent 30%),
    linear-gradient(145deg, rgba(8,24,30,.88), rgba(10,36,48,.82) 42%, rgba(28,44,79,.86));
  border-color:rgba(170,223,255,.16);
  box-shadow:
    0 24px 52px rgba(0,0,0,.34),
    inset 0 1px 0 rgba(210,244,255,.08),
    inset 0 -1px 0 rgba(210,244,255,.04);
}
.setup-page[data-external-theme="dark"] .play-running__eyebrow{color:#88a6b8}
.setup-page[data-external-theme="dark"] .play-running__title{color:#f4fffd}
.setup-page[data-external-theme="dark"] .play-running__mode-chip{background:rgba(255,255,255,.05);border-color:rgba(202,255,246,.1);color:#cfeee6}
.setup-page[data-external-theme="dark"] .play-running__mode-chip--owner{background:rgba(52,199,154,.14);border-color:rgba(52,199,154,.24);color:#9ff4bf}
.setup-page[data-external-theme="dark"] .play-running__mode-chip--accent[data-tone='info']{background:rgba(45,140,255,.16);border-color:rgba(132,187,255,.16);color:#b7d3ff}
.setup-page[data-external-theme="dark"] .play-running__mode-chip--accent[data-tone='warn']{background:rgba(230,161,58,.18);border-color:rgba(230,161,58,.24);color:#ffd18a}
.setup-page[data-external-theme="dark"] .play-running__mode-chip--accent[data-tone='danger']{background:rgba(220,90,96,.18);border-color:rgba(220,90,96,.24);color:#ffb5bf}
.setup-page[data-external-theme="dark"] .play-running__ownership{background:linear-gradient(118deg,rgba(202,255,246,.06),rgba(255,255,255,.025));border-color:rgba(202,255,246,.1)}
.setup-page[data-external-theme="dark"] .play-running__ownership span{background:rgba(255,255,255,.04);border-color:rgba(202,255,246,.08)}
.setup-page[data-external-theme="dark"] .play-running__ownership strong{color:#8aa6b2}
.setup-page[data-external-theme="dark"] .play-running__ownership em{color:#f4fffd}
.setup-page[data-external-theme="dark"] .play-running__route-card{background:rgba(255,255,255,.04);border-color:rgba(202,255,246,.09)}
.setup-page[data-external-theme="dark"] .play-running__route-card::before{background:rgba(202,255,246,.18)}
.setup-page[data-external-theme="dark"] .play-running__route-card[data-active="true"]{background:linear-gradient(125deg,rgba(52,199,154,.13),rgba(45,140,255,.1));border-color:rgba(202,255,246,.14);box-shadow:inset 0 1px 0 rgba(202,255,246,.06)}
.setup-page[data-external-theme="dark"] .play-running__route-card strong{color:#dff8ff}
.setup-page[data-external-theme="dark"] .play-running__route-card em{color:#a4bac3}
.setup-page[data-external-theme="dark"] .play-running__loop{background:rgba(255,141,92,.14);border-color:rgba(255,141,92,.2);color:#ffc39e}
.setup-page[data-external-theme="dark"] .play-running__stop{background:rgba(187,58,73,.12);border-color:rgba(255,150,162,.14);color:#ffb8c0}
.setup-page[data-external-theme="dark"] .play-running__stat{background:rgba(255,255,255,.04);border-color:rgba(202,255,246,.1);box-shadow:inset 0 1px 0 rgba(202,255,246,.05)}
.setup-page[data-external-theme="dark"] .play-running__stat-label{color:#8aa6b2}
.setup-page[data-external-theme="dark"] .play-running__stat-value{color:#f4fffd}
.setup-page[data-external-theme="dark"] .play-running__stat-note{color:#a4bac3}
.setup-page[data-external-theme="dark"] .play-running__meter{background:rgba(255,255,255,.04);border-color:rgba(202,255,246,.1)}
.setup-page[data-external-theme="dark"] .play-running__bar-head{color:#a4bac3}
.setup-page[data-external-theme="dark"] .play-running__bar-head strong{color:#f4fffd}
.setup-page[data-external-theme="dark"] .play-running__bar{background:rgba(202,255,246,.08)}
.setup-page[data-external-theme="dark"] .play-running__meta{color:#9bb1b7}
.setup-page[data-external-theme="dark"] .play-running__statusline{background:rgba(255,255,255,.04);border-color:rgba(202,255,246,.1);color:#cfeee6}
.setup-page[data-external-theme="dark"] .play-running__statusline strong{color:#f4fffd}
.setup-page[data-external-theme="dark"] .play-running__statusline span{color:#a4bac3}
.setup-page[data-external-theme="dark"] .play-running__statusline[data-tone="warn"]{background:rgba(230,161,58,.18);border-color:rgba(230,161,58,.24)}
.setup-page[data-external-theme="dark"] .play-running__statusline[data-tone="warn"] strong,.setup-page[data-external-theme="dark"] .play-running__statusline[data-tone="warn"] span{color:#ffd18a}
.setup-page[data-external-theme="dark"] .play-running__statusline[data-tone="danger"]{background:rgba(220,90,96,.18);border-color:rgba(220,90,96,.24)}
.setup-page[data-external-theme="dark"] .play-running__statusline[data-tone="danger"] strong,.setup-page[data-external-theme="dark"] .play-running__statusline[data-tone="danger"] span{color:#ffb5bf}
.setup-page[data-external-theme="dark"] .play-running__diag{background:rgba(255,255,255,.05);border-color:rgba(202,255,246,.1);color:#cfeee6}
.setup-page[data-external-theme="dark"] .play-running__diag[data-tone="warn"]{background:rgba(230,161,58,.18);border-color:rgba(230,161,58,.24);color:#ffd18a}
.setup-page[data-external-theme="dark"] .play-running__diag[data-tone="danger"]{background:rgba(220,90,96,.18);border-color:rgba(220,90,96,.24);color:#ffb5bf}
.setup-page[data-external-theme="dark"] .play-running__stop-map{background:linear-gradient(145deg,rgba(255,255,255,.05),rgba(202,255,246,.025));border-color:rgba(202,255,246,.1);box-shadow:inset 0 1px 0 rgba(202,255,246,.06)}
.setup-page[data-external-theme="dark"] .play-running__stop-map[data-tone="warn"]{background:linear-gradient(145deg,rgba(230,161,58,.16),rgba(255,255,255,.035));border-color:rgba(230,161,58,.22)}
.setup-page[data-external-theme="dark"] .play-running__stop-map[data-tone="danger"]{background:linear-gradient(145deg,rgba(220,90,96,.16),rgba(255,255,255,.035));border-color:rgba(220,90,96,.24)}
.setup-page[data-external-theme="dark"] .play-running__stop-map-head span{color:#8aa6b2}
.setup-page[data-external-theme="dark"] .play-running__stop-map-head strong{color:#f4fffd}
.setup-page[data-external-theme="dark"] .play-running__stop-map-head small{color:#9bb1b7}
.setup-page[data-external-theme="dark"] .play-running__stop-track{background:rgba(202,255,246,.08);box-shadow:inset 0 1px 3px rgba(0,0,0,.22)}
.setup-page[data-external-theme="dark"] .play-running__stop-baseline{box-shadow:0 0 0 3px rgba(8,24,30,.82),0 0 10px rgba(52,199,154,.24)}
.setup-page[data-external-theme="dark"] .play-running__stop-baseline::after{color:#9ff4bf}
.setup-page[data-external-theme="dark"] .play-running__stop-marker{box-shadow:0 0 0 3px rgba(8,24,30,.82),0 0 14px rgba(207,238,230,.18);background:#cfeee6;color:#cfeee6}
.setup-page[data-external-theme="dark"] .play-running__stop-marker[data-tone="warn"]{background:#ffd18a;color:#ffd18a}
.setup-page[data-external-theme="dark"] .play-running__stop-marker[data-tone="danger"]{background:#ffb5bf;color:#ffb5bf}
.setup-page[data-external-theme="dark"] .play-running__stop-axis{color:#8aa6b2}
.setup-page[data-external-theme="dark"] .play-running__stop-legend span{background:rgba(255,255,255,.05);border-color:rgba(202,255,246,.1);color:#cfeee6}
.setup-page[data-external-theme="dark"] .play-running__stop-legend span[data-tone="warn"]{background:rgba(230,161,58,.18);border-color:rgba(230,161,58,.24);color:#ffd18a}
.setup-page[data-external-theme="dark"] .play-running__stop-legend span[data-tone="danger"]{background:rgba(220,90,96,.18);border-color:rgba(220,90,96,.24);color:#ffb5bf}
.setup-page[data-external-theme="dark"] .play-running__threshold-explain{background:rgba(230,161,58,.15);border-color:rgba(230,161,58,.22);color:#ffd18a}
.setup-page[data-external-theme="dark"] .play-running__threshold-explain span:nth-child(2){color:#ffe0a8}
.setup-page[data-external-theme="dark"] .play-running__threshold-explain[data-tone="ok"]{background:rgba(52,199,154,.12);border-color:rgba(52,199,154,.2);color:#9ff4bf}
.setup-page[data-external-theme="dark"] .play-running__threshold-explain[data-tone="danger"]{background:rgba(220,90,96,.16);border-color:rgba(220,90,96,.24);color:#ffb5bf}

/* Cockpit consolidation: one glance at the top, thin launchers below. */
.flow-dashboard__device-pill {
  appearance: none;
  display: inline-flex;
  align-items: center;
  justify-content: center;
  min-width: 0;
  max-width: 178px;
  margin-left: auto;
  padding: 5px 8px;
  border-radius: 999px;
  border: 1px solid rgba(120,140,160,.16);
  color: #1f4d7a;
  background: rgba(255,255,255,.44);
  font: inherit;
  font-size: 11px;
  line-height: 1;
  white-space: nowrap;
  overflow: hidden;
  text-overflow: ellipsis;
  font-variant-numeric: tabular-nums;
  cursor: pointer;
  transition: transform .18s ease, background .18s ease, border-color .18s ease, box-shadow .18s ease;
}
.flow-dashboard__device-pill:hover { transform: translateY(-1px); }
.flow-dashboard__device-pill[data-tone='ok'] { color: #0b6b53; background: rgba(52,199,154,.14); border-color: rgba(52,199,154,.24); }
.flow-dashboard__device-pill[data-tone='warn'] { color: #8a5a18; background: rgba(230,161,58,.16); border-color: rgba(230,161,58,.26); }
.flow-dashboard__device-pill[data-tone='idle'] { color: #6a8086; }
.flow-dashboard__device-pill[data-open='true'],
.flow-dashboard__tile[data-open='true'],
.flow-dashboard__ghost[data-open='true'] {
  border-color: rgba(45,140,255,.32);
  background: rgba(45,140,255,.12);
  box-shadow: inset 0 1px 0 rgba(255,255,255,.58), 0 8px 18px rgba(45,140,255,.12);
}
.flow-panel {
  --cockpit-light-x: 40%;
  --cockpit-light-y: -18%;
  --cockpit-light-opacity: .52;
  --flow-panel-width: 620px;
  position: sticky !important;
  top: 92px !important;
  z-index: 79 !important;
  width: min(var(--flow-panel-width), 100%);
  max-width: 100%;
  margin: -14px 0 var(--s-3) auto;
  padding: 8px;
  border: 1px solid rgba(120,140,160,.18);
  border-radius: 20px;
  background:
    radial-gradient(96% 160% at 14% -36%, rgba(255,255,255,.92), transparent 58%),
    linear-gradient(135deg, rgba(255,255,255,.74), rgba(238,248,247,.6));
  box-shadow:
    0 18px 40px rgba(45,69,84,.16),
    inset 0 1px 0 rgba(255,255,255,.86),
    inset 0 0 0 1px rgba(255,255,255,.3);
  backdrop-filter: blur(26px) saturate(1.48) contrast(1.03);
  -webkit-backdrop-filter: blur(26px) saturate(1.48) contrast(1.03);
  isolation: isolate;
  overflow: hidden;
  transform: translateZ(0);
  transition: background .22s ease, border-color .22s ease, box-shadow .22s ease;
}
.flow-panel[data-panel='device'] {
  --flow-panel-width: 760px;
  margin-left: 0;
  margin-right: auto;
}
.flow-panel[data-panel='output'] { --flow-panel-width: 540px; }
.flow-panel[data-panel='sensor'] { --flow-panel-width: 620px; }
.flow-panel[data-panel='safety'] { --flow-panel-width: 560px; }
.flow-panel[data-panel='commands'] { --flow-panel-width: 680px; }
.flow-panel::before,
.flow-panel::after {
  content: '';
  position: absolute;
  inset: 0;
  pointer-events: none;
  border-radius: inherit;
}
.flow-panel::before {
  z-index: 1;
  background:
    radial-gradient(56% 150% at var(--cockpit-light-x) var(--cockpit-light-y), rgba(255,255,255,.72), rgba(255,255,255,.2) 30%, transparent 64%),
    linear-gradient(108deg, transparent 0%, rgba(255,255,255,.28) 28%, transparent 58%);
  mix-blend-mode: screen;
  opacity: var(--cockpit-light-opacity);
  transition: opacity .18s ease;
}
.flow-panel::after {
  z-index: 2;
  box-shadow:
    inset 0 0 0 1px rgba(255,255,255,.36),
    inset 0 10px 18px rgba(255,255,255,.22),
    inset 0 -16px 24px rgba(28,71,86,.06);
}
.setup-page.webgl-cockpit-glass-active .flow-panel {
  border-color: rgba(255,255,255,.78);
  background:
    linear-gradient(126deg, rgba(255,255,255,.28), rgba(255,255,255,.12) 46%, rgba(222,246,242,.2)),
    rgba(255,255,255,.14);
  box-shadow:
    0 20px 46px rgba(42,64,76,.2),
    inset 0 1px 0 rgba(255,255,255,.82),
    inset 0 -16px 28px rgba(38,78,96,.08),
    inset 0 0 0 1px rgba(255,255,255,.28);
  backdrop-filter: blur(16px) saturate(1.62) contrast(1.05) brightness(1.06);
  -webkit-backdrop-filter: blur(16px) saturate(1.62) contrast(1.05) brightness(1.06);
}
.setup-page.webgl-cockpit-glass-active .flow-panel::before {
  opacity: .62;
}
.setup-page.webgl-cockpit-glass-active .flow-panel::after {
  box-shadow:
    inset 0 0 0 1px rgba(255,255,255,.5),
    inset 0 12px 20px rgba(255,255,255,.24),
    inset 0 -20px 28px rgba(35,74,92,.07);
}
.flow-panel__head {
  display: grid;
  grid-template-columns: auto minmax(0, 1fr) auto;
  align-items: center;
  gap: 8px;
  margin-bottom: 6px;
}
.flow-panel__head,
.flow-panel__device,
.flow-panel__meter-grid,
.flow-panel__battery-grid,
.flow-panel__sensor-actions,
.flow-panel__calibration,
.flow-panel__command-grid,
.flow-panel__command-list,
.flow-panel__empty {
  position: relative;
  z-index: 3;
}
.flow-panel__head span,
.flow-panel__meter span,
.flow-panel__status span,
.flow-panel__command-grid em {
  color: var(--accent);
  font-size: 10px;
  font-weight: var(--fw-title);
  letter-spacing: .14em;
  text-transform: uppercase;
}
.flow-panel__head strong,
.flow-panel__meter strong,
.flow-panel__status strong,
.flow-panel__command-grid strong {
  min-width: 0;
  color: var(--ink);
  font-size: 13px;
  font-weight: var(--fw-title);
  white-space: nowrap;
  overflow: hidden;
  text-overflow: ellipsis;
  font-variant-numeric: tabular-nums;
}
.flow-panel__head em,
.flow-panel__meter em,
.flow-panel__status em {
  color: var(--muted);
  font-size: 11px;
  font-style: normal;
  white-space: nowrap;
  overflow: hidden;
  text-overflow: ellipsis;
}
.flow-panel__meter-grid,
.flow-panel__battery-grid {
  display: grid;
  grid-template-columns: repeat(3, minmax(0, 1fr));
  gap: 6px;
}
.flow-panel__meter,
.flow-panel__status,
.flow-panel__calibration,
.flow-panel__command-grid,
.flow-panel__empty {
  min-width: 0;
  padding: 8px;
  border-radius: 14px;
  border: 1px solid rgba(120,140,160,.14);
  background: rgba(255,255,255,.48);
  box-shadow: inset 0 1px 0 rgba(255,255,255,.58);
}
.flow-panel__meter { display: grid; grid-template-columns: auto 1fr; align-items: center; gap: 5px 10px; }
.flow-panel__meter i { grid-column: 1 / -1; height: 8px; border-radius: 999px; background: rgba(120,140,160,.16); overflow: hidden; }
.flow-panel__meter i b { display: block; height: 100%; border-radius: inherit; background: linear-gradient(90deg, #34c79a, #2d8cff); transition: width .2s ease; }
.flow-panel__meter[data-tone='warn'] i b { background: linear-gradient(90deg, #ffd477, #e6a13a); }
.flow-panel__meter[data-tone='danger'] i b { background: linear-gradient(90deg, #ff7d86, #c8324b); }
.flow-panel__status { display: flex; flex-direction: column; justify-content: center; gap: 4px; }
.flow-panel__battery-grid { grid-template-columns: repeat(2, minmax(170px, 1fr)) minmax(140px, .7fr); align-items: stretch; }
.flow-panel__device {
  display: grid;
  grid-template-columns: minmax(150px, .9fr) minmax(150px, 1fr) minmax(120px, .7fr) minmax(210px, 1.1fr) auto;
  align-items: stretch;
  gap: 8px;
}
.flow-panel__device-card,
.flow-panel__device-picker,
.flow-panel__device-actions,
.flow-panel__device-empty {
  min-width: 0;
  padding: 8px;
  border-radius: 14px;
  border: 1px solid rgba(120,140,160,.14);
  background: rgba(255,255,255,.48);
  box-shadow: inset 0 1px 0 rgba(255,255,255,.58);
}
.setup-page.webgl-cockpit-glass-active .flow-panel__device-card,
.setup-page.webgl-cockpit-glass-active .flow-panel__device-picker,
.setup-page.webgl-cockpit-glass-active .flow-panel__device-actions,
.setup-page.webgl-cockpit-glass-active .flow-panel__device-empty,
.setup-page.webgl-cockpit-glass-active .flow-panel__meter,
.setup-page.webgl-cockpit-glass-active .flow-panel__status,
.setup-page.webgl-cockpit-glass-active .flow-panel__calibration,
.setup-page.webgl-cockpit-glass-active .flow-panel__command-grid,
.setup-page.webgl-cockpit-glass-active .flow-panel__empty {
  border-color: rgba(255,255,255,.32);
  background: linear-gradient(180deg, rgba(255,255,255,.28), rgba(255,255,255,.14));
  box-shadow:
    inset 0 1px 0 rgba(255,255,255,.58),
    inset 0 -1px rgba(60,96,108,.07);
  backdrop-filter: blur(8px) saturate(1.22);
  -webkit-backdrop-filter: blur(8px) saturate(1.22);
}
.flow-panel__device-card,
.flow-panel__device-picker {
  display: flex;
  flex-direction: column;
  justify-content: center;
  gap: 4px;
}
.flow-panel__device-card span,
.flow-panel__device-picker span {
  color: var(--accent);
  font-size: 10px;
  font-weight: var(--fw-title);
  letter-spacing: .14em;
  text-transform: uppercase;
}
.flow-panel__device-card strong,
.flow-panel__device-picker strong {
  min-width: 0;
  color: var(--ink);
  font-size: 13px;
  font-weight: var(--fw-title);
  white-space: nowrap;
  overflow: hidden;
  text-overflow: ellipsis;
  font-variant-numeric: tabular-nums;
}
.flow-panel__device-card em,
.flow-panel__device-picker em {
  min-width: 0;
  color: var(--muted);
  font-size: 11px;
  font-style: normal;
  white-space: nowrap;
  overflow: hidden;
  text-overflow: ellipsis;
}
.flow-panel__device-card[data-tone='ok'] { background: rgba(52,199,154,.12); border-color: rgba(52,199,154,.22); }
.flow-panel__device-card[data-tone='warn'] { background: rgba(230,161,58,.14); border-color: rgba(230,161,58,.24); }
.flow-panel__device-card[data-tone='danger'],
.flow-panel__device-card[data-tone='off'] { background: rgba(220,90,96,.12); border-color: rgba(220,90,96,.22); }
.flow-panel__device-card[data-tone='idle'] { background: rgba(255,255,255,.36); color: #667b82; }
.flow-panel__device-card--hero strong { font-size: 15px; }
.flow-panel__device-select { width: 100%; }
.flow-panel__device-select :deep(.el-select__wrapper) {
  min-height: 34px;
  border-radius: 12px;
  background: rgba(255,255,255,.58);
  box-shadow: inset 0 0 0 1px rgba(255,255,255,.62);
}
.flow-panel__device-actions {
  display: flex;
  align-items: center;
  justify-content: flex-end;
  gap: 6px;
}
.flow-panel__device-actions :deep(.el-button) {
  min-height: 32px;
  padding: 6px 10px;
}
.flow-panel__device-empty {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 10px;
  color: var(--muted);
  font-size: 12px;
}
.sensor-battery-card--panel { min-height: 84px; }
.sensor-rail__tempo--panel { min-height: 84px; }
.flow-panel__calibration { margin-top: 6px; }
.flow-panel__calibration-head { display: flex; align-items: center; justify-content: space-between; gap: 8px; margin-bottom: 6px; color: var(--muted); font-size: 11px; }
.flow-panel__command-grid {
  display: grid;
  grid-template-columns: repeat(3, minmax(0, 1fr));
  gap: 8px;
  margin-bottom: 8px;
}
.flow-panel__command-grid span { display: flex; align-items: center; justify-content: space-between; gap: 8px; min-width: 0; padding: 8px 10px; border-radius: 12px; background: rgba(255,255,255,.5); }
.flow-panel__command-list { list-style: none; margin: 0; padding: 0; display: flex; flex-direction: column; gap: 6px; max-height: 228px; overflow: auto; }
.flow-panel__empty { margin: 0; color: var(--muted); font-size: 12px; }
.flow-panel[data-panel='device'] .flow-panel__device {
  grid-template-columns: repeat(3, minmax(0, 1fr));
}
.flow-panel[data-panel='device'] .flow-panel__device-picker,
.flow-panel[data-panel='device'] .flow-panel__device-actions {
  grid-column: 1 / -1;
}
.flow-panel[data-panel='device'] .flow-panel__device-actions {
  justify-content: flex-start;
  flex-wrap: wrap;
}
.flow-panel[data-panel='sensor'] .flow-panel__battery-grid {
  grid-template-columns: repeat(3, minmax(0, 1fr));
  gap: 5px;
}
.flow-panel[data-panel='sensor'] .sensor-battery-card--panel {
  grid-template-columns: 24px minmax(0, 1fr);
  gap: 7px;
  min-height: 58px;
  padding: 6px 8px;
  border-radius: 12px;
}
.flow-panel[data-panel='sensor'] .sensor-battery-card__gauge {
  width: 22px;
  height: 46px;
  filter: none;
}
.flow-panel[data-panel='sensor'] .sensor-battery-card__cap {
  width: 10px;
  height: 3px;
  margin-bottom: 2px;
}
.flow-panel[data-panel='sensor'] .sensor-battery-card__shell {
  width: 18px;
  height: 38px;
  border-width: 1px;
  border-radius: 6px;
}
.flow-panel[data-panel='sensor'] .sensor-battery-card__ticks {
  inset: 4px 3px;
  background: repeating-linear-gradient(to top, rgba(31,77,122,.13) 0, rgba(31,77,122,.13) 1px, transparent 1px, transparent 8px);
}
.flow-panel[data-panel='sensor'] .sensor-battery-card__fill {
  left: 2px;
  right: 2px;
  bottom: 2px;
  border-radius: 4px;
}
.flow-panel[data-panel='sensor'] .sensor-battery-card__copy {
  gap: 2px;
}
.flow-panel[data-panel='sensor'] .sensor-battery-card__copy strong {
  font-size: 17px;
}
.flow-panel[data-panel='sensor'] .sensor-battery-card__copy em,
.flow-panel[data-panel='sensor'] .sensor-rail__tempo em {
  font-size: 10px;
}
.flow-panel[data-panel='sensor'] .sensor-rail__tempo--panel {
  min-height: 58px;
  padding: 6px 8px;
  border-radius: 12px;
  gap: 1px;
}
.flow-panel[data-panel='sensor'] .sensor-rail__tempo span {
  font-size: 9px;
}
.flow-panel[data-panel='sensor'] .sensor-rail__tempo strong {
  font-size: 13px;
  line-height: 1.05;
}
.flow-panel[data-panel='sensor'] .sensor-rail__spark {
  display: none;
}
.flow-panel[data-panel='sensor'] .flow-panel__calibration {
  margin-top: 5px;
  padding: 7px;
}
.flow-panel[data-panel='sensor'] .flow-panel__sensor-actions {
  margin-top: 5px;
}
.flow-panel[data-panel='sensor'] .flow-panel__calibration-head {
  margin-bottom: 5px;
  gap: 6px;
  overflow: hidden;
}
.flow-panel[data-panel='sensor'] .flow-panel__calibration-head span {
  min-width: 0;
  white-space: nowrap;
  overflow: hidden;
  text-overflow: ellipsis;
}
.flow-panel[data-panel='sensor'] .sensor-rail__scale-body--panel {
  grid-template-columns: repeat(2, minmax(0, 1fr));
  gap: 5px;
}
.flow-panel[data-panel='sensor'] .sensor-rail__scale-body--panel .sensor-scale {
  gap: 5px;
  padding: 7px 8px;
  border-radius: 12px;
}
.flow-panel[data-panel='sensor'] .sensor-scale__row {
  align-items: center;
}
.flow-panel[data-panel='sensor'] .sensor-scale__heading small {
  display: none;
}
.flow-panel[data-panel='sensor'] .sensor-scale__pill {
  padding: 2px 6px;
  font-size: 10px;
}
.flow-panel[data-panel='sensor'] .sensor-scale__slider {
  height: 20px;
}
.flow-panel[data-panel='sensor'] .sensor-scale__quick--panel {
  grid-template-columns: repeat(4, minmax(0, 1fr));
  gap: 4px;
}
.flow-panel[data-panel='sensor'] .sensor-scale__preset--panel {
  min-height: 24px;
  padding: 0 6px;
  font-size: 10px;
}
.flow-panel[data-panel='safety'] .ceiling-drop--panel {
  margin-top: 0;
  padding: 8px;
  gap: 8px;
}
.flow-panel[data-panel='safety'] .ceiling-drop__col {
  flex-basis: 100%;
}
.flow-panel[data-panel='safety'] .ceiling-drop__note {
  display: none;
}
.flow-panel[data-panel='commands'] .flow-panel__command-list {
  max-height: 104px;
}
.flow-panel[data-panel='commands'] .flow-panel__command-grid {
  margin-bottom: 6px;
}
.flow-panel[data-panel='commands'] .flow-panel__command-grid span {
  padding: 6px 8px;
}
.flow-panel-enter-active,
.flow-panel-leave-active { transition: opacity .18s ease, transform .18s ease; }
.flow-panel-enter-from,
.flow-panel-leave-to { opacity: 0; transform: translateY(-6px); }

.quick-dock,
.sensor-strip,
.output-rail--merged,
.sensor-rail--merged,
.ceiling-rail--merged {
  border: 1px solid rgba(120,140,160,.16);
  background: linear-gradient(118deg, rgba(255,255,255,.58), rgba(235,247,246,.42));
  box-shadow: inset 0 1px 0 rgba(255,255,255,.62), 0 8px 18px rgba(45,69,84,.07);
}
.quick-dock {
  display: grid;
  grid-template-columns: repeat(4, minmax(82px, 1fr)) minmax(148px, .85fr);
  gap: 8px;
  padding: 8px;
  border-radius: 18px;
}
.quick-dock__action,
.quick-dock__device {
  min-width: 0;
  min-height: 50px;
  border-radius: 14px;
  border: 1px solid rgba(120,140,160,.14);
  background: rgba(255,255,255,.46);
  color: var(--ink);
  box-shadow: inset 0 1px 0 rgba(255,255,255,.54);
}
.quick-dock__action {
  display: grid;
  grid-template-columns: 24px minmax(0, 1fr);
  grid-template-rows: 1fr 1fr;
  align-items: center;
  gap: 0 8px;
  padding: 7px 9px;
  font: inherit;
  text-align: left;
  cursor: pointer;
  transition: transform .18s ease, border-color .18s ease, background .18s ease;
}
.quick-dock__action:hover:not(:disabled) { transform: translateY(-1px); border-color: rgba(45,140,255,.26); background: rgba(45,140,255,.08); }
.quick-dock__action:disabled { opacity: .58; cursor: not-allowed; }
.quick-dock__action strong,
.quick-dock__device strong { min-width: 0; color: var(--ink); font-size: 12px; font-weight: var(--fw-title); white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
.quick-dock__action em,
.quick-dock__device em { min-width: 0; color: var(--muted); font-size: 10px; font-style: normal; white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
.quick-dock__glyph { grid-row: 1 / 3; width: 22px; height: 22px; border-radius: 8px; background: linear-gradient(135deg, #34c79a, #2d8cff); box-shadow: 0 8px 14px rgba(45,140,255,.18); }
.quick-dock__glyph[data-kind='tavern'] { background: linear-gradient(135deg, #ffb24b, #e06f44); }
.quick-dock__glyph[data-kind='pulse'] { background: linear-gradient(135deg, #34c79a, #0b9e74); }
.quick-dock__glyph[data-kind='stop'],
.quick-dock__action--stop .quick-dock__glyph { background: linear-gradient(135deg, #ff7d86, #c8324b); }
.quick-dock__action--stop { color: #9b2a2a; }
.quick-dock__device {
  display: flex;
  align-items: center;
  gap: 9px;
  padding: 7px 10px;
}
.quick-dock__device > span { min-width: 0; display: flex; flex-direction: column; gap: 3px; }
.quick-dock__battery,
.sensor-rail__merged-meters i,
.ceiling-rail__merged-bars i,
.output-rail__meters i {
  position: relative;
  display: inline-block;
  width: 14px;
  height: 30px;
  border: 1px solid rgba(31,77,122,.28);
  border-radius: 5px;
  background: rgba(255,255,255,.54);
  overflow: hidden;
  box-shadow: inset 0 0 0 1px rgba(255,255,255,.52);
}
.quick-dock__battery::before,
.sensor-rail__merged-meters i::before,
.ceiling-rail__merged-bars i::before,
.output-rail__meters i::before {
  content: '';
  position: absolute;
  left: 4px;
  top: -3px;
  width: 6px;
  height: 3px;
  border-radius: 2px 2px 0 0;
  background: rgba(31,77,122,.38);
}
.quick-dock__battery b,
.sensor-rail__merged-meters b,
.ceiling-rail__merged-bars b,
.output-rail__meters b {
  position: absolute;
  left: 2px;
  right: 2px;
  bottom: 2px;
  min-height: 2px;
  border-radius: 3px;
  background: linear-gradient(180deg, #74f6cf, #1dbd8f);
  transition: height .18s linear, background .18s ease;
}
.quick-dock__device[data-tone='warn'] .quick-dock__battery b,
.sensor-rail__merged-meters i[data-tone='warn'] b,
.output-rail__meters i[data-tone='warn'] b { background: linear-gradient(180deg, #ffd477, #e6a13a); }
.sensor-rail__merged-meters i[data-tone='danger'] b,
.output-rail__meters i[data-tone='danger'] b { background: linear-gradient(180deg, #ff7d86, #c8324b); }
.sensor-strip,
.output-rail--merged,
.sensor-rail--merged,
.ceiling-rail--merged {
  min-height: 52px;
  border-radius: 16px;
  cursor: default;
}
.sensor-strip {
  display: grid;
  grid-template-columns: minmax(112px, .44fr) minmax(260px, 1fr) auto auto;
  align-items: center;
  gap: 8px;
  padding: 8px;
}
.sensor-strip__shortcut {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 8px;
  min-width: 0;
  min-height: 34px;
  padding: 0 11px;
  border: 1px solid rgba(120,140,160,.14);
  border-radius: 999px;
  background: rgba(255,255,255,.46);
  color: var(--ink);
  font: inherit;
  text-align: left;
  cursor: pointer;
}
.sensor-strip__shortcut span {
  color: var(--accent);
  font-size: 10px;
  font-weight: var(--fw-title);
  letter-spacing: .14em;
  text-transform: uppercase;
  white-space: nowrap;
}
.sensor-strip__shortcut strong {
  min-width: 0;
  color: var(--ink);
  font-size: 12px;
  font-weight: var(--fw-title);
  white-space: nowrap;
  overflow: hidden;
  text-overflow: ellipsis;
}
.sensor-rail__merged-meters,
.ceiling-rail__merged-bars,
.output-rail__meters { display: inline-flex; align-items: flex-end; gap: 5px; flex: 0 0 auto; }
.sensor-strip__preset { display: flex; align-items: center; gap: 6px; min-width: 0; }
.sensor-strip__select { min-width: 0; flex: 1 1 160px; }
.sensor-strip__select :deep(.el-select__wrapper) { min-height: 34px; border-radius: 12px; background: rgba(255,255,255,.58); box-shadow: inset 0 0 0 1px rgba(255,255,255,.62); }
.sensor-strip__select :deep(.el-select__selected-item) { min-width: 0; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
.sensor-strip__button {
  min-height: 34px;
  padding: 0 11px;
  border-radius: 999px;
  border: 1px solid rgba(120,140,160,.16);
  background: rgba(255,255,255,.48);
  color: #1f4d7a;
  font: inherit;
  font-size: 12px;
  white-space: nowrap;
  cursor: pointer;
}
.sensor-strip__button:disabled { opacity: .56; cursor: not-allowed; }
.sensor-strip__button--auto[data-active='true'] { color: #0b6b53; background: rgba(52,199,154,.16); border-color: rgba(52,199,154,.28); }
.sensor-strip--panel {
  grid-template-columns: minmax(180px, 1fr) auto auto;
  min-height: 38px;
  padding: 5px;
  gap: 5px;
  border-radius: 13px;
}
.sensor-strip--panel .sensor-strip__preset {
  min-width: 0;
}
.sensor-strip--panel .sensor-strip__select :deep(.el-select__wrapper) {
  min-height: 30px;
  border-radius: 10px;
}
.sensor-strip--panel .sensor-strip__button {
  min-height: 30px;
  padding: 0 9px;
  font-size: 11px;
}
.compact-state-lane {
  display: grid;
  grid-template-columns: repeat(3, minmax(0, 1fr));
  gap: 8px;
}
.compact-state-lane > * { min-width: 0; }
.output-rail--merged {
  display: grid;
  grid-template-columns: auto auto minmax(0, 1fr) auto;
  align-items: center;
  gap: 10px;
  padding: 8px 10px;
}
.output-rail--merged strong,
.sensor-rail__merged strong,
.ceiling-rail__merged strong { min-width: 0; color: var(--ink); font-size: 13px; font-weight: var(--fw-title); white-space: nowrap; overflow: hidden; text-overflow: ellipsis; font-variant-numeric: tabular-nums; }
.output-rail--merged em,
.sensor-rail__merged em,
.ceiling-rail__merged em { color: var(--muted); font-size: 11px; font-style: normal; white-space: nowrap; }
.output-rail__label,
.sensor-rail__merged-label,
.ceiling-rail__merged-label { color: var(--accent); font-size: 10px; font-weight: var(--fw-title); letter-spacing: .14em; text-transform: uppercase; white-space: nowrap; }
.output-rail__meters i:nth-child(2) b,
.ceiling-rail__merged-bars i[data-kind='shock'] b { background: linear-gradient(180deg, #c18bf0, #7c5cff); }
.compact-state-lane .output-rail--merged,
.compact-state-lane .sensor-rail__merged,
.compact-state-lane .ceiling-rail__merged {
  grid-template-columns: auto auto minmax(0, 1fr);
  gap: 5px 9px;
  min-height: 58px;
}
.compact-state-lane .output-rail__label,
.compact-state-lane .sensor-rail__merged-label,
.compact-state-lane .ceiling-rail__merged-label,
.compact-state-lane .output-rail__meters,
.compact-state-lane .sensor-rail__merged-meters,
.compact-state-lane .ceiling-rail__merged-bars {
  grid-row: 1 / 3;
}
.compact-state-lane .output-rail--merged strong,
.compact-state-lane .sensor-rail__merged strong,
.compact-state-lane .ceiling-rail__merged strong {
  align-self: end;
}
.compact-state-lane .output-rail--merged em,
.compact-state-lane .sensor-rail__merged em,
.compact-state-lane .ceiling-rail__merged em {
  grid-column: 3;
  align-self: start;
  min-width: 0;
  overflow: hidden;
  text-overflow: ellipsis;
}

.sensor-rail--merged,
.ceiling-rail--merged {
  display: block !important;
  padding: 0;
  overflow: hidden;
}
.sensor-rail--merged > :not(.sensor-rail__merged),
.ceiling-rail--merged > :not(.ceiling-rail__merged) { display: none !important; }
.sensor-rail__merged,
.ceiling-rail__merged {
  display: grid;
  grid-template-columns: auto auto minmax(0, 1fr) auto;
  align-items: center;
  gap: 10px;
  min-height: 52px;
  padding: 8px 10px;
}
.ceiling-rail__merged-bars i[data-kind='strength'] b { background: linear-gradient(180deg, #74f6cf, #1dbd8f); }
.ceiling-rail[data-tone='warn'] .ceiling-rail__merged-bars i[data-kind='strength'] b,
.ceiling-rail[data-tone='warn'] .ceiling-rail__merged-bars i[data-kind='shock'] b { background: linear-gradient(180deg, #ffd477, #e6a13a); }
.ceiling-rail[data-tone='danger'] .ceiling-rail__merged-bars i[data-kind='strength'] b,
.ceiling-rail[data-tone='danger'] .ceiling-rail__merged-bars i[data-kind='shock'] b { background: linear-gradient(180deg, #ff7d86, #c8324b); }
.output-rail--merged:hover,
.sensor-rail--merged:hover,
.ceiling-rail--merged:hover { transform: translateY(-1px); border-color: rgba(45,140,255,.24); }

.setup-page[data-external-theme='dark'] .flow-dashboard__device-pill,
.setup-page[data-external-theme='dark'] .quick-dock,
.setup-page[data-external-theme='dark'] .sensor-strip,
.setup-page[data-external-theme='dark'] .output-rail--merged,
.setup-page[data-external-theme='dark'] .sensor-rail--merged,
.setup-page[data-external-theme='dark'] .ceiling-rail--merged,
.setup-page[data-external-theme='dark'] .flow-panel {
  border-color: rgba(202,255,246,.12);
  background:
    radial-gradient(96% 160% at 14% -36%, rgba(202,255,246,.16), transparent 58%),
    linear-gradient(118deg, rgba(8,24,30,.72), rgba(10,36,48,.56));
  box-shadow:
    inset 0 1px 0 rgba(202,255,246,.1),
    inset 0 0 0 1px rgba(202,255,246,.05),
    0 12px 28px rgba(0,0,0,.24);
}
.setup-page[data-external-theme='dark'] .quick-dock__action,
.setup-page[data-external-theme='dark'] .quick-dock__device,
.setup-page[data-external-theme='dark'] .sensor-strip__shortcut,
.setup-page[data-external-theme='dark'] .sensor-strip__button,
.setup-page[data-external-theme='dark'] .flow-panel__device-card,
.setup-page[data-external-theme='dark'] .flow-panel__device-picker,
.setup-page[data-external-theme='dark'] .flow-panel__device-actions,
.setup-page[data-external-theme='dark'] .flow-panel__device-empty,
.setup-page[data-external-theme='dark'] .flow-panel__meter,
.setup-page[data-external-theme='dark'] .flow-panel__status,
.setup-page[data-external-theme='dark'] .flow-panel__calibration,
.setup-page[data-external-theme='dark'] .flow-panel__command-grid,
.setup-page[data-external-theme='dark'] .flow-panel__empty {
  background: rgba(255,255,255,.05);
  border-color: rgba(202,255,246,.1);
  box-shadow: inset 0 1px 0 rgba(202,255,246,.06);
}
.setup-page[data-external-theme='dark'] .quick-dock__action strong,
.setup-page[data-external-theme='dark'] .quick-dock__device strong,
.setup-page[data-external-theme='dark'] .sensor-strip__shortcut strong,
.setup-page[data-external-theme='dark'] .output-rail--merged strong,
.setup-page[data-external-theme='dark'] .sensor-rail__merged strong,
.setup-page[data-external-theme='dark'] .ceiling-rail__merged strong,
.setup-page[data-external-theme='dark'] .flow-panel__head strong,
.setup-page[data-external-theme='dark'] .flow-panel__device-card strong,
.setup-page[data-external-theme='dark'] .flow-panel__device-picker strong,
.setup-page[data-external-theme='dark'] .flow-panel__meter strong,
.setup-page[data-external-theme='dark'] .flow-panel__status strong,
.setup-page[data-external-theme='dark'] .flow-panel__command-grid strong { color: #f4fffd; }
.setup-page[data-external-theme='dark'] .quick-dock__action em,
.setup-page[data-external-theme='dark'] .quick-dock__device em,
.setup-page[data-external-theme='dark'] .output-rail--merged em,
.setup-page[data-external-theme='dark'] .sensor-rail__merged em,
.setup-page[data-external-theme='dark'] .ceiling-rail__merged em,
.setup-page[data-external-theme='dark'] .flow-panel__head em,
.setup-page[data-external-theme='dark'] .flow-panel__device-card em,
.setup-page[data-external-theme='dark'] .flow-panel__device-picker em,
.setup-page[data-external-theme='dark'] .flow-panel__meter em,
.setup-page[data-external-theme='dark'] .flow-panel__status em { color: #a4bac3; }
.setup-page[data-external-theme='dark'] .sensor-strip__select :deep(.el-select__wrapper),
.setup-page[data-external-theme='dark'] .flow-panel__device-select :deep(.el-select__wrapper) { background: rgba(255,255,255,.05); box-shadow: inset 0 0 0 1px rgba(202,255,246,.1); }
.setup-page[data-external-theme='dark'].webgl-cockpit-glass-active .flow-panel {
  border-color: rgba(216,255,249,.16);
  background:
    linear-gradient(126deg, rgba(214,255,249,.1), rgba(116,210,226,.035) 48%, rgba(38,77,94,.14)),
    rgba(8,24,30,.22);
  box-shadow:
    0 20px 46px rgba(0,0,0,.36),
    inset 0 1px 0 rgba(232,255,251,.16),
    inset 0 -18px 28px rgba(0,0,0,.22),
    inset 0 0 0 1px rgba(202,255,246,.06);
  backdrop-filter: blur(16px) saturate(1.68) contrast(1.07) brightness(1.03);
  -webkit-backdrop-filter: blur(16px) saturate(1.68) contrast(1.07) brightness(1.03);
}
.setup-page[data-external-theme='dark'].webgl-cockpit-glass-active .flow-panel::before {
  background:
    radial-gradient(56% 150% at var(--cockpit-light-x) var(--cockpit-light-y), rgba(232,255,251,.36), rgba(166,238,230,.1) 32%, transparent 64%),
    linear-gradient(108deg, transparent 0%, rgba(202,255,246,.08) 28%, transparent 58%);
  opacity: .56;
}
.setup-page[data-external-theme='dark'].webgl-cockpit-glass-active .flow-panel::after {
  box-shadow:
    inset 0 0 0 1px rgba(232,255,251,.12),
    inset 0 12px 20px rgba(202,255,246,.055),
    inset 0 -20px 28px rgba(0,0,0,.2);
}
.setup-page[data-external-theme='dark'].webgl-cockpit-glass-active .flow-panel__device-card,
.setup-page[data-external-theme='dark'].webgl-cockpit-glass-active .flow-panel__device-picker,
.setup-page[data-external-theme='dark'].webgl-cockpit-glass-active .flow-panel__device-actions,
.setup-page[data-external-theme='dark'].webgl-cockpit-glass-active .flow-panel__device-empty,
.setup-page[data-external-theme='dark'].webgl-cockpit-glass-active .flow-panel__meter,
.setup-page[data-external-theme='dark'].webgl-cockpit-glass-active .flow-panel__status,
.setup-page[data-external-theme='dark'].webgl-cockpit-glass-active .flow-panel__calibration,
.setup-page[data-external-theme='dark'].webgl-cockpit-glass-active .flow-panel__command-grid,
.setup-page[data-external-theme='dark'].webgl-cockpit-glass-active .flow-panel__empty {
  border-color: rgba(202,255,246,.1);
  background: linear-gradient(180deg, rgba(255,255,255,.065), rgba(255,255,255,.03));
  box-shadow:
    inset 0 1px 0 rgba(202,255,246,.08),
    inset 0 -1px rgba(0,0,0,.18);
}

@media (max-width: 1100px) {
  .quick-dock { grid-template-columns: repeat(4, minmax(82px, 1fr)); }
  .quick-dock__device { grid-column: 1 / -1; min-height: 42px; }
  .flow-panel__device { grid-template-columns: repeat(2, minmax(0, 1fr)); }
  .flow-panel__device-picker,
  .flow-panel__device-actions { grid-column: 1 / -1; }
  .flow-panel__device-actions { justify-content: flex-start; flex-wrap: wrap; }
  .sensor-strip { grid-template-columns: minmax(112px, .5fr) minmax(220px, 1fr) repeat(2, auto); }
}
@media (max-width: 720px) {
  .flow-panel { top: 86px !important; }
  .flow-panel__head,
  .flow-panel__device,
  .flow-panel__meter-grid,
  .flow-panel__battery-grid,
  .flow-panel__command-grid,
  .sensor-strip,
  .compact-state-lane,
  .output-rail--merged,
  .sensor-rail__merged,
  .ceiling-rail__merged { grid-template-columns: 1fr; }
  .quick-dock { grid-template-columns: repeat(2, minmax(0, 1fr)); }
  .quick-dock__device { grid-column: 1 / -1; }
  .sensor-strip__preset { flex-wrap: wrap; }
  .sensor-strip__select { flex-basis: 100%; }
  .flow-panel__device-actions { justify-content: stretch; flex-wrap: wrap; }
  .flow-panel__device-actions :deep(.el-button) { flex: 1 1 86px; }
}

/* Declutter pass: the companion card should not repeat the cockpit. */
.console-card--chat .chat-context {
  margin: -4px 0 2px;
  color: var(--muted);
  font-size: 12px;
}
.command-timeline--compact {
  display: grid !important;
  grid-template-columns: auto auto minmax(0, 1fr) auto;
  align-items: center;
  gap: 10px;
  min-height: 42px;
  padding: 7px 10px;
  border: 1px solid rgba(120,140,160,.14);
  border-radius: 16px;
  background: linear-gradient(118deg, rgba(255,255,255,.54), rgba(235,247,246,.4));
  box-shadow: inset 0 1px 0 rgba(255,255,255,.58), 0 8px 18px rgba(45,69,84,.06);
  cursor: pointer;
}
.command-timeline--compact strong {
  color: var(--ink);
  font-size: 12px;
  font-weight: var(--fw-title);
  white-space: nowrap;
}
.command-timeline--compact em {
  min-width: 0;
  color: var(--muted);
  font-size: 11px;
  font-style: normal;
  white-space: nowrap;
  overflow: hidden;
  text-overflow: ellipsis;
}
.command-timeline--compact .command-timeline__toggle {
  margin-left: 0;
}
.quick-dock {
  grid-template-columns: repeat(4, minmax(82px, 1fr)) !important;
}
.play-strip {
  display: grid;
  grid-template-columns: auto minmax(170px, 230px) minmax(120px, 1fr) auto minmax(348px, 1.05fr);
  align-items: center;
  gap: 8px;
  min-height: 44px;
  padding: 7px 10px;
  border: 1px solid rgba(120,140,160,.14);
  border-radius: 16px;
  background: linear-gradient(118deg, rgba(255,255,255,.54), rgba(235,247,246,.4));
  box-shadow: inset 0 1px 0 rgba(255,255,255,.58), 0 8px 18px rgba(45,69,84,.06);
}
.play-strip__label {
  color: var(--accent);
  font-size: 10px;
  font-weight: var(--fw-title);
  letter-spacing: .14em;
  text-transform: uppercase;
  white-space: nowrap;
}
.play-strip__select {
  min-width: 0;
}
.play-strip__select :deep(.el-select__wrapper) {
  min-height: 34px;
  border-radius: 12px;
  background: rgba(255,255,255,.58);
  box-shadow: inset 0 0 0 1px rgba(255,255,255,.62);
}
.play-strip__hint {
  min-width: 0;
  color: var(--muted);
  font-size: 11px;
  white-space: nowrap;
  overflow: hidden;
  text-overflow: ellipsis;
}
.play-strip__sensor-tools {
  grid-column: auto;
  display: grid;
  grid-template-columns: auto minmax(128px, 1fr) auto auto;
  align-items: center;
  gap: 6px;
  min-width: 0;
  padding-left: 10px;
  border-left: 1px solid rgba(120,140,160,.14);
}
.play-strip__sensor-label {
  color: var(--accent);
  font-size: 10px;
  font-weight: var(--fw-title);
  letter-spacing: .14em;
  text-transform: uppercase;
  white-space: nowrap;
}
.play-strip__sensor-preset {
  min-width: 0;
  flex-wrap: nowrap;
}
.play-strip__sensor-tools .sensor-strip__button {
  min-height: 30px;
  padding: 0 10px;
}
.play-strip__sensor-tools .sensor-strip__select :deep(.el-select__wrapper) {
  min-height: 30px;
  border-radius: 10px;
}
.setup-page[data-external-theme='dark'] .command-timeline--compact {
  border-color: rgba(202,255,246,.1);
  background: linear-gradient(118deg, rgba(8,24,30,.58), rgba(10,36,48,.46));
  box-shadow: inset 0 1px 0 rgba(202,255,246,.06), 0 8px 18px rgba(0,0,0,.18);
}
.setup-page[data-external-theme='dark'] .command-timeline--compact strong {
  color: #f4fffd;
}
.setup-page[data-external-theme='dark'] .play-strip {
  border-color: rgba(202,255,246,.1);
  background: linear-gradient(118deg, rgba(8,24,30,.58), rgba(10,36,48,.46));
  box-shadow: inset 0 1px 0 rgba(202,255,246,.06), 0 8px 18px rgba(0,0,0,.18);
}
.setup-page[data-external-theme='dark'] .play-strip__select :deep(.el-select__wrapper) {
  background: rgba(255,255,255,.05);
  box-shadow: inset 0 0 0 1px rgba(202,255,246,.1);
}
.setup-page[data-external-theme='dark'] .play-strip__sensor-tools {
  border-left-color: rgba(202,255,246,.1);
}
@media (max-width: 1180px) {
  .command-timeline--compact {
    grid-template-columns: auto minmax(0, 1fr) auto;
  }
  .command-timeline--compact em {
    display: none;
  }
  .play-strip {
    grid-template-columns: auto minmax(132px, 1fr) auto minmax(236px, 1.05fr);
  }
  .play-strip__sensor-tools {
    grid-template-columns: auto minmax(96px, 1fr) auto auto;
  }
  .play-strip__sensor-tools .sensor-strip__button {
    padding: 0 8px;
  }
  .play-strip__hint {
    display: none;
  }
}
@media (max-width: 760px) {
  .play-strip {
    grid-template-columns: auto minmax(128px, 1fr) auto;
  }
  .play-strip__sensor-tools {
    grid-column: 1 / -1;
    grid-template-columns: auto minmax(132px, 1fr) auto auto;
    padding-left: 0;
    padding-top: 7px;
    border-left: 0;
    border-top: 1px solid rgba(120,140,160,.12);
  }
  .setup-page[data-external-theme='dark'] .play-strip__sensor-tools {
    border-top-color: rgba(202,255,246,.1);
  }
}
@media (max-width: 560px) {
  .play-strip {
    grid-template-columns: 1fr;
  }
  .play-strip__sensor-tools {
    grid-template-columns: 1fr;
  }
  .play-strip__sensor-preset {
    flex-wrap: wrap;
  }
  .play-strip__sensor-tools .sensor-strip__select {
    flex-basis: 100%;
  }
}

/* Only pressure sensors use the vertical battery metaphor. Output and safety use slim bars. */
.compact-state-lane {
  grid-template-columns: repeat(2, minmax(0, 1fr)) !important;
}
.compact-state-lane .sensor-rail--merged {
  display: none !important;
}
.compact-state-lane .output-rail--merged,
.compact-state-lane .ceiling-rail__merged {
  grid-template-columns: auto minmax(52px, 64px) minmax(0, 1fr);
}
.compact-state-lane .output-rail__meters,
.compact-state-lane .ceiling-rail__merged-bars {
  display: grid;
  grid-template-rows: repeat(2, 5px);
  align-content: center;
  gap: 4px;
  width: 58px;
}
.compact-state-lane .output-rail__meters i,
.compact-state-lane .ceiling-rail__merged-bars i {
  width: 58px;
  height: 5px;
  border: 0;
  border-radius: 999px;
  background: rgba(120,140,160,.16);
  box-shadow: none;
}
.compact-state-lane .output-rail__meters i::before,
.compact-state-lane .ceiling-rail__merged-bars i::before {
  display: none;
}
.compact-state-lane .output-rail__meters b,
.compact-state-lane .ceiling-rail__merged-bars b {
  position: static;
  display: block;
  height: 100%;
  min-height: 0;
  max-width: 100%;
  border-radius: inherit;
  background: linear-gradient(90deg, #34c79a, #2d8cff);
}
.compact-state-lane .output-rail__meters i:nth-child(2) b,
.compact-state-lane .ceiling-rail__merged-bars i[data-kind='shock'] b {
  background: linear-gradient(90deg, #b06ad6, #7c5cff);
}
.compact-state-lane .output-rail__meters i[data-tone='warn'] b,
.compact-state-lane .ceiling-rail[data-tone='warn'] .ceiling-rail__merged-bars b {
  background: linear-gradient(90deg, #ffd477, #e6a13a);
}
.compact-state-lane .output-rail__meters i[data-tone='danger'] b,
.compact-state-lane .ceiling-rail[data-tone='danger'] .ceiling-rail__merged-bars b {
  background: linear-gradient(90deg, #ff7d86, #c8324b);
}
</style>
