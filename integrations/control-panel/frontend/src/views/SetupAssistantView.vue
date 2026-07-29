<template>
  <div
    ref="setupPageRef"
    class="setup-page"
    :class="{ 'setup-page--welcome': welcomeCoverOpen, 'webgl-glass-active': liquidGlassActive, 'webgl-cockpit-glass-active': cockpitGlassActive }"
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
    <header v-if="!welcomeCoverOpen" class="console-header">
      <div>
        <div class="console-header__eyebrow">DEVICE ACCESS</div>
        <h1>设备接入</h1>
      </div>
      <div class="console-header__actions">
        <el-tag :type="overallReadyTone" effect="plain" round>{{ overallReadyText }}</el-tag>
        <button type="button" class="console-header__icon-action console-header__theme-action" :title="themeToggleTitle" :aria-label="themeToggleTitle" @click="toggleThemeMode">
          <el-icon><Sunny /></el-icon>
          <el-icon><Moon /></el-icon>
        </button>
        <button type="button" class="console-header__icon-action" :data-spinning="headerRefreshing ? 'true' : 'false'" title="刷新状态" aria-label="刷新状态" :disabled="headerRefreshing" @click="refreshFromHeader">
          <el-icon><Refresh /></el-icon>
        </button>
        <button type="button" class="console-header__emergency" :disabled="busy === 'stop'" @click="stopAll">
          <el-icon><VideoPause /></el-icon>
          <span>暂停</span>
        </button>
      </div>
    </header>

    <div v-if="themeTransitionActive" :key="themeTransitionKey" class="theme-transition" :data-target="themeTransitionTarget" aria-hidden="true">
      <span class="theme-transition__wash"></span>
      <span class="theme-transition__symbol">
        <el-icon><Sunny /></el-icon>
        <el-icon><Moon /></el-icon>
      </span>
    </div>

    <el-alert v-if="!welcomeCoverOpen && pageError" :title="pageError" type="error" :closable="false" show-icon class="page-alert" />
    <el-alert v-if="!welcomeCoverOpen && notice.text" :title="notice.text" :type="notice.type" :closable="false" show-icon class="page-alert" />

    <section
      v-if="welcomeCoverOpen"
      class="welcome-cover"
      aria-labelledby="xiaonian-welcome-title"
    >
      <div class="welcome-cover__grain" aria-hidden="true"></div>
      <div class="welcome-cover__topline">
        <span>ST IOT BRIDGE</span>
        <em>小念设备精灵</em>
      </div>
      <div class="welcome-cover__stage">
        <div class="welcome-cover__copy">
          <span class="welcome-cover__kicker">XIAONIAN ATELIER</span>
          <h2 id="xiaonian-welcome-title">
            <span>让剧情有体温，</span>
            <span>让设备懂分寸。</span>
          </h2>
          <p>沉浸不是失控。小念把暧昧、节奏与回应，交还给可停止、可收回、可掌控的边界。</p>
          <div class="welcome-cover__promise" aria-label="进入后的核心流程">
            <span><b>剧情</b>读懂此刻</span>
            <span><b>设备</b>守住分寸</span>
            <span><b>感应</b>回到剧情</span>
          </div>
          <div class="welcome-cover__legal" :data-legal-read="welcomeLegalRead ? 'true' : 'false'" aria-label="安全与责任确认">
            <button type="button" class="welcome-cover__legal-teaser" @click="openWelcomeLegal">
              {{ welcomeLegalRead ? '已阅读完整安全声明，点击可重新查看' : '点击阅读完整安全声明……' }}
            </button>
            <div v-if="welcomeLegalRead" class="welcome-cover__legal-confirm">
              <label class="welcome-cover__consent">
                <input v-model="welcomeConsentAccepted" type="checkbox" />
                <span>我已阅读并知晓以上细则，自行承担合法合规和设备安全责任。</span>
              </label>
              <div class="welcome-cover__actions">
                <button type="button" class="welcome-cover__primary" :disabled="!welcomeReadyToEnter" @click="enterWelcomeFlow">开始使用</button>
                <button type="button" class="welcome-cover__secondary" :disabled="!welcomeReadyToEnter" @click="openWelcomePanel('bridge')">配置模型 / 酒馆</button>
              </div>
            </div>
          </div>
        </div>
        <div class="welcome-cover__object" aria-label="当前准备状态">
          <span class="welcome-cover__seal">XN</span>
          <dl>
            <div>
              <dt>设备</dt>
              <dd>{{ onlineCount > 0 ? '已接入' : '待接入' }}</dd>
            </div>
            <div>
              <dt>模型</dt>
              <dd>{{ aiConfigStatusText }}</dd>
            </div>
            <div>
              <dt>酒馆</dt>
              <dd>{{ bridge?.reachable ? '已就绪' : (sillyTavernPluginInstalled ? '待启动' : '待部署') }}</dd>
            </div>
            <div>
              <dt>窗口</dt>
              <dd>{{ viewportLabel }}</dd>
            </div>
          </dl>
        </div>
      </div>
      <div class="welcome-cover__ribbon" aria-label="首次引导">
        <article>
          <span>ACCESS</span>
          <strong>快速开始</strong>
          <p>{{ onlineCount > 0 ? '设备归位，模型入席；低强试拍，酒馆开场。' : '接入设备，模型入席；低强试拍，酒馆开场。' }}</p>
        </article>
        <article>
          <span>MODEL</span>
          <strong>模型配置</strong>
          <p>{{ aiConfigLocalOnly ? '本地就绪，酒馆待启；启动之后，一键同频。' : (aiConfigReady ? '密钥入库，两端同源；酒馆承接，小念同频。' : (aiConfigNeedsSync ? '本地已存，一键同步；两端同源，小念同频。' : '自备密钥，本地留存；保存之后，小念同频。')) }}</p>
        </article>
        <article>
          <span>TAVERN</span>
          <strong>本次更新</strong>
          <p>{{ bridge?.reachable ? '酒馆承接，语音随行；感应回流，总控归一。' : '多端入口，语音随行；感应回流，总控归一。' }}</p>
        </article>
        <article>
          <span>SAFETY</span>
          <strong>安全说明</strong>
          <p>成年自愿，合法合规；边界先行，急停常在。</p>
        </article>
      </div>
      <transition name="welcome-legal-layer">
        <div
          v-if="welcomeLegalOpen"
          :key="welcomeLegalSessionKey"
          class="welcome-cover__legal-backdrop"
        >
          <section
            class="welcome-cover__legal-layer"
            role="dialog"
            aria-modal="true"
            aria-labelledby="welcome-legal-title"
          >
            <button type="button" class="welcome-cover__legal-close" aria-label="关闭完整安全声明" @click="welcomeLegalOpen = false">×</button>
            <div class="welcome-cover__legal-meta" aria-hidden="true">
              <span class="welcome-cover__legal-layer-kicker">SAFETY ACKNOWLEDGEMENT</span>
              <span class="welcome-cover__legal-read-note">阅读完成后方可继续</span>
            </div>
            <div class="welcome-cover__legal-lines" aria-label="完整安全声明正文">
              <p
                v-for="(line, idx) in welcomeLegalTypedLines"
                :key="line.text"
                :data-line="idx < WELCOME_LEGAL_HEADLINE_COUNT ? line.text : undefined"
                :id="idx === 0 ? 'welcome-legal-title' : undefined"
                :class="{
                  'welcome-cover__legal-line--headline': idx < WELCOME_LEGAL_HEADLINE_COUNT,
                  'welcome-cover__legal-line--body': idx >= WELCOME_LEGAL_HEADLINE_COUNT,
                }"
                :style="welcomeLegalLineStyle(line, idx)"
              >
                <span v-if="idx < WELCOME_LEGAL_HEADLINE_COUNT" class="welcome-cover__legal-title-text">{{ line.text }}</span>
                <span v-else class="welcome-cover__legal-text" :aria-label="line.text">
                  <template
                    v-for="(char, charIdx) in line.chars"
                    :key="`${line.text}-${charIdx}`"
                  >
                    <span
                      v-if="welcomeLegalCharVisible(char)"
                      class="welcome-cover__legal-char"
                      :class="{
                        'welcome-cover__legal-char--composing': welcomeLegalCharComposing(char),
                        'welcome-cover__legal-char--committed': welcomeLegalCharCommitted(char),
                      }"
                      :data-pinyin="char.pinyin"
                      :data-has-pinyin="char.pinyin ? 'true' : 'false'"
                      :style="welcomeLegalCharStyle(char)"
                    >
                      <span v-if="welcomeLegalCharComposing(char)" class="welcome-cover__legal-pinyin" aria-hidden="true">
                        <span class="welcome-cover__legal-pinyin-letter">{{ welcomeLegalVisiblePinyin(char) }}</span>
                      </span>
                      <span v-if="welcomeLegalCharCommitted(char)" class="welcome-cover__legal-glyph">{{ char.text }}</span>
                    </span>
                  </template>
                </span>
              </p>
            </div>
            <button type="button" class="welcome-cover__legal-ack" :disabled="welcomeLegalGateActive" @click="ackWelcomeLegal">
              {{ welcomeLegalRevealActive ? '正在录入安全声明' : (welcomeLegalCountdownActive ? `请继续阅读 ${welcomeLegalRemainingSeconds}s` : '我已同意') }}
            </button>
          </section>
        </div>
      </transition>
    </section>

    <section
      v-if="!welcomeCoverOpen"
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
          <span class="flow-dashboard__device-full">{{ cockpitDeviceCompactLabel }}</span>
          <span class="flow-dashboard__device-micro">{{ cockpitDeviceMicroLabel }}</span>
        </button>
      </div>
      <button type="button" class="flow-dashboard__tile flow-dashboard__tile--bars" :data-tone="cockpitOutputTone" :data-open="isFlowPanelOpen('output')" @click="toggleFlowPanel('output')">
        <span>输出</span>
        <div class="flow-dashboard__battery-pair" aria-label="输出通道">
          <span
            v-for="meter in outputBatteryMeters"
            :key="`output-mini-${meter.id}`"
            class="flow-dashboard__battery-item"
            :title="`${meter.label} ${meter.raw} ${meter.route}`"
          >
            <small>{{ meter.label }}</small>
            <i :data-tone="meter.tone" aria-hidden="true"><b :style="{ transform: `scaleY(${meter.scale})` }"></b></i>
            <em>{{ meter.percent }}</em>
          </span>
        </div>
        <strong class="flow-dashboard__tile-summary">{{ cockpitOutputMeta }}</strong>
      </button>
      <button type="button" class="flow-dashboard__tile flow-dashboard__tile--sensor" :data-tone="cockpitSensorTone" :data-open="isFlowPanelOpen('sensor')" @click="toggleFlowPanel('sensor')">
        <span>感应</span>
        <div class="flow-dashboard__battery-pair" aria-label="感应通道">
          <span
            v-for="meter in sensorBatteryMeters"
            :key="`mini-${meter.id}`"
            class="flow-dashboard__battery-item"
            :title="`${meter.label} ${meter.percent} 原始 ${meter.raw}`"
          >
            <small>{{ meter.label }}</small>
            <i :data-tone="meter.tone" aria-hidden="true"><b :style="{ transform: `scaleY(${meter.scale})` }"></b></i>
            <em>{{ meter.percent }}</em>
          </span>
        </div>
        <strong class="flow-dashboard__tile-summary">{{ cockpitSensorMeta }}</strong>
      </button>
      <button type="button" class="flow-dashboard__tile" :data-tone="cockpitSafetyTone" :data-open="isFlowPanelOpen('safety')" @click="toggleFlowPanel('safety')">
        <span>安全</span>
        <strong class="flow-dashboard__safety-values" :aria-label="cockpitSafetyCompactSummary">
          <i>震{{ aiCeiling }}</i>
          <i>电{{ aiShockCeiling }}</i>
        </strong>
        <em>{{ cockpitSafetyMeta }}</em>
      </button>
      <div class="flow-dashboard__actions" aria-label="常用操作">
        <button type="button" class="flow-dashboard__ghost" :data-open="isFlowPanelOpen('bridge')" @click="toggleFlowPanel('bridge')">接入</button>
        <button type="button" class="flow-dashboard__ghost" :data-open="isFlowPanelOpen('commands')" @click="toggleFlowPanel('commands')">指令</button>
      </div>
    </section>

    <transition name="flow-panel">
      <section
        v-if="!welcomeCoverOpen && openFlowPanels.length"
        ref="flowPanelRef"
        class="flow-panel"
        data-panel="stack"
        data-view="focus"
        data-count="1"
        :data-open-count="openFlowPanels.length"
        :data-active-panel="activeFlowPanel"
        :data-detail="activeFlowPanel ? 'true' : 'false'"
        :style="flowPanelPositionStyle"
        aria-live="polite"
        @pointermove="handleCockpitPointerMove"
        @pointerleave="resetCockpitPointer"
      >
        <nav class="flow-panel__dock" aria-label="已打开的控制模块">
          <div
            v-for="panel in openFlowPanels"
            :key="`flow-dock-${panel}`"
            class="flow-panel__dock-item"
            :data-slot="panel"
            :data-active="activeFlowPanel === panel"
          >
            <button
              type="button"
              class="flow-panel__dock-main"
              :aria-current="activeFlowPanel === panel ? 'page' : undefined"
              :aria-label="`展开${flowPanelLabel(panel)}完整调整`"
              @click="focusFlowPanel(panel)"
            >
              <span>{{ flowPanelLabel(panel) }}</span>
              <strong>{{ flowPanelDockSummary(panel) }}</strong>
              <i aria-hidden="true">›</i>
            </button>
            <button type="button" class="flow-panel__dock-close" :aria-label="`关闭${flowPanelLabel(panel)}子菜单`" @click.stop="closeFlowPanel(panel)">×</button>
          </div>
        </nav>

        <section v-if="activeFlowPanel === 'device'" class="flow-panel__pane" data-panel="device">
          <div class="flow-panel__head">
            <span>设备状态</span>
            <strong>{{ cockpitDeviceCompactLabel }}</strong>
            <em>{{ controlFocusHeadline }} · {{ cockpitDeviceMeta }}</em>
            <button type="button" class="flow-panel__close" aria-label="关闭设备状态面板" @click="closeFlowPanel('device')">×</button>
          </div>
          <div v-if="activeDevice" class="flow-panel__device">
            <div class="flow-panel__device-card flow-panel__device-card--hero" :data-tone="activeDevice.connected ? 'ok' : 'idle'">
              <span>{{ activeDevice.connected ? '在线设备' : '离线设备' }}</span>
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
                :placeholder="activeDeviceLocked ? '运行中，先暂停再切换' : '选择设备'"
              >
                <el-option
                  v-for="dev in devices"
                  :key="dev.id"
                  :label="devicePickerLabel(dev)"
                  :value="dev.id"
                />
              </el-select>
              <strong v-else>{{ activeDeviceShortLabel }}</strong>
              <em>{{ activeDeviceLocked ? activeDeviceLockNote : '对话、玩法、感应和试运行都会落到这台设备。' }}</em>
            </div>
            <div class="flow-panel__device-actions">
              <el-button v-if="activeDeviceTransportLabel === 'BLE'" size="small" plain @click="openProvision">连接 MQTT</el-button>
              <el-button size="small" plain :disabled="!aiConfigReady" @click="quickChip('说下当前在线设备和当前状态')">概况</el-button>
              <el-button size="small" type="primary" plain :loading="busy === 'test-pulse'" :disabled="!activeDevice.connected" @click="testPulse">试运行</el-button>
            </div>
          </div>
          <div v-else class="flow-panel__device-empty">
            <span>尚无设备接入</span>
            <el-button size="small" type="primary" plain @click="openProvision">开始配对</el-button>
          </div>
        </section>

        <section v-if="activeFlowPanel === 'bridge'" class="flow-panel__pane" data-panel="bridge">
          <div class="flow-panel__head">
            <span>酒馆接入</span>
            <strong>{{ bridgePanelSummary }}</strong>
            <em>{{ bridgePanelMeta }}</em>
            <button type="button" class="flow-panel__close" aria-label="关闭酒馆接入面板" @click="closeFlowPanel('bridge')">×</button>
          </div>
          <div class="flow-panel__bridge">
            <div class="flow-panel__bridge-facts" :data-tone="bridgePanelTone">
              <span>
                <em>插件</em>
                <strong>{{ bridge?.reachable ? '在线' : (sillyTavernPluginInstalled ? '已部署' : '待部署') }}</strong>
              </span>
              <span>
                <em>桥接</em>
                <strong>{{ bridgeStatus.enabled ? '已启用' : '未启用' }}</strong>
              </span>
              <span>
                <em>目标</em>
                <strong class="mono">{{ bridgeSettings.defaultDeviceId || activeDevice?.id || '未选择' }}</strong>
              </span>
              <span>
                <em>网关</em>
                <strong class="mono">{{ bridgeSettings.gatewayUrl || '本机默认' }}</strong>
              </span>
            </div>

            <div v-if="machineProfiles.length" class="flow-panel__machine-profile">
              <label class="flow-panel__machine-profile-label" for="machine-profile-select">安装机型</label>
              <el-select
                id="machine-profile-select"
                v-model="selectedMachineProfile"
                size="small"
                :disabled="sillyTavernActionLocked"
                class="flow-panel__machine-profile-select"
              >
                <el-option
                  v-for="profile in machineProfiles"
                  :key="profile.key"
                  :value="profile.key"
                  :label="profile.recommended ? `${profile.label} ✓ 推荐（检测到你的电脑）` : profile.label"
                />
              </el-select>
              <span v-if="machineProfileIsOverridden" class="flow-panel__machine-profile-note">
                你选的不是本机机型（本机是 {{ detectedMachineLabel }}）。这适用于为另一台电脑准备离线包；本机在线安装仍按实际环境进行。
              </span>
              <span v-else-if="!machineProfileSupported" class="flow-panel__machine-profile-note">
                没能识别你的系统类型，请手动选择与你电脑相符的一项。
              </span>
            </div>

            <div class="flow-panel__bridge-actions">
              <el-button class="flow-panel__bridge-primary" size="small" type="primary" :loading="sillyTavernPrimaryBusy" :disabled="sillyTavernPrimaryDisabled" @click="runSillyTavernPrimaryAction">
                {{ sillyTavernPrimaryLabel }}
              </el-button>
              <el-button size="small" plain :loading="busy === 'apply-bridge-enabled'" :disabled="bridgeStatus.enabled || !activeDevice?.connected || sillyTavernActionLocked" @click="applyBridge(true)">
                {{ bridgeStatus.enabled ? '桥接已启用' : '启用桥接' }}
              </el-button>
              <el-button size="small" plain :loading="sillyTavernInstallMode === 'offline' && sillyTavernInstallRunning" :disabled="!sillyTavernOfflineAvailable || sillyTavernActionLocked" :title="sillyTavernOfflineHint" @click="provisionSillyTavern('offline')">
                {{ sillyTavernOfflineAvailable ? '离线安装' : '未附离线包' }}
              </el-button>
              <el-button v-if="sillyTavernPluginInstalled && !sillyTavernBridgeReady" size="small" type="primary" :loading="busy === 'open-st'" :disabled="sillyTavernActionLocked" @click="openSillyTavern">启动酒馆</el-button>
              <el-button v-if="sillyTavernPluginInstalled" size="small" plain :loading="sillyTavernInstallMode === 'managed' && sillyTavernInstallRunning" :disabled="sillyTavernActionLocked" @click="provisionSillyTavern('managed')">重新部署</el-button>
              <el-button size="small" link :disabled="sillyTavernInstallRunning" @click="openSillyTavernOfficialGuide">官方说明</el-button>
              <el-button size="small" link :disabled="sillyTavernInstallRunning" @click="copySillyTavernInstallCommand">复制命令</el-button>
            </div>

            <div v-if="sillyTavernInstallFeedbackVisible" class="flow-panel__install-progress" :data-tone="sillyTavernInstallTone" role="status" aria-live="polite">
              <div class="flow-panel__install-progress-head">
                <strong>{{ sillyTavernInstallProgress.message }}</strong>
                <span>{{ sillyTavernInstallModeLabel }} · {{ sillyTavernInstallProgress.percent }}%</span>
              </div>
              <div class="flow-panel__install-track" aria-hidden="true">
                <i :style="sillyTavernInstallProgressStyle"></i>
              </div>
              <p>{{ sillyTavernInstallRecoveryHint }}</p>
              <details v-if="sillyTavernInstallError" class="flow-panel__install-detail">
                <summary>查看失败信息</summary>
                <pre>{{ sillyTavernInstallError }}</pre>
              </details>
            </div>

            <p class="flow-panel__bridge-hint">{{ bridgeSetupHint }}</p>

            <div class="flow-panel__model">
              <div class="flow-panel__subhead">
                <span>剧情模型</span>
                <strong>{{ aiConfigStatusText }}</strong>
              </div>
              <div v-if="!showAiConfigForm" class="model-summary model-summary--panel" role="status" aria-label="当前剧情模型配置">
                <div class="model-summary__main">
                  <span>当前模型</span>
                  <strong>{{ aiModelSummary }}</strong>
                  <em>密钥已保存，本页不显示内容。</em>
                </div>
                <el-button size="small" plain @click="aiConfigExpanded = true">修改</el-button>
              </div>
              <div v-else class="model-form model-form--panel">
                <el-select v-model="aiForm.provider" size="small" aria-label="模型服务" @change="onAiProviderChange">
                  <el-option v-for="item in aiProviderOptions" :key="item.id" :label="item.label" :value="item.id" />
                </el-select>
                <el-input v-model="aiForm.model" size="small" :placeholder="selectedAiProvider.defaultModel || '模型名称'" @input="markAiDirty" />
                <div v-if="selectedAiProviderModels.length" class="model-candidates model-candidates--panel" role="list" aria-label="可选模型">
                  <button
                    v-for="m in selectedAiProviderModels"
                    :key="m"
                    type="button"
                    class="model-chip"
                    :class="{ active: aiForm.model === m }"
                    @click="aiForm.model = m; markAiDirty()"
                  >{{ m }}</button>
                </div>
                <el-input v-model="aiForm.apiKey" size="small" type="password" show-password :placeholder="aiKeyPlaceholder" @input="markAiDirty" />
                <el-input v-if="selectedAiProvider.baseUrlField" v-model="aiForm.baseUrl" size="small" placeholder="兼容接口地址" @input="markAiDirty" />
              </div>
              <div class="flow-panel__model-actions">
                <span>{{ aiConfigHelperText }}</span>
                <el-button v-if="showAiConfigForm" size="small" type="primary" :loading="busy === 'save-ai'" @click="saveAiConfig">保存模型</el-button>
                <el-button v-if="showAiConfigForm && aiConfigReady && !aiFormDirty" size="small" plain @click="aiConfigExpanded = false">收起</el-button>
              </div>
            </div>
          </div>
        </section>

        <section v-if="activeFlowPanel === 'output'" class="flow-panel__pane" data-panel="output">
          <div class="flow-panel__head">
            <span>设备输出</span>
            <strong>{{ cockpitOutputSummary }}</strong>
            <em>{{ cockpitOutputMeta }}</em>
            <button type="button" class="flow-panel__close" aria-label="关闭设备输出面板" @click="closeFlowPanel('output')">×</button>
          </div>
          <div class="flow-panel__battery-grid flow-panel__battery-grid--output">
            <div
              v-for="meter in outputBatteryMeters"
              :key="`output-panel-${meter.id}`"
              class="sensor-battery-card sensor-battery-card--panel output-battery-card"
              :data-tone="meter.tone"
              :data-active="meter.pct > 0"
            >
              <div class="sensor-battery-card__gauge" aria-hidden="true">
                <span class="sensor-battery-card__cap"></span>
                <span class="sensor-battery-card__shell">
                  <span class="sensor-battery-card__ticks"></span>
                  <span class="sensor-battery-card__fill" :style="{ transform: `scaleY(${meter.scale})` }"></span>
                </span>
              </div>
              <div class="sensor-battery-card__copy">
                <span>{{ meter.label }}</span>
                <strong>{{ meter.raw }}</strong>
                <em>{{ meter.percent }} · {{ meter.route }}</em>
              </div>
            </div>
            <div class="flow-panel__status" :data-tone="runtimePlayStatus.active ? 'play' : cockpitTone">
              <span>{{ runtimePlayStatus.active ? '玩法运行' : '控制模式' }}</span>
              <strong>{{ runtimePlayStatus.active ? runtimePlayStatus.title : cockpitModeTitle }}</strong>
              <em>{{ runtimePlayStatus.active ? cockpitModeHint : '小念自由控档；玩法启动后本地接管。' }}</em>
            </div>
          </div>

          <div v-if="livePlay.running" class="flow-panel__play-runner" :data-tone="playThresholdTone">
            <div class="flow-panel__play-head">
              <div>
                <span>本地玩法接管</span>
                <strong>{{ livePlay.title }}</strong>
                <em>{{ playModeLabel }} · {{ playRuntimeDeviceLabel }}</em>
              </div>
              <button type="button" class="flow-panel__play-stop" @click="terminatePlay">停止玩法</button>
            </div>
            <div class="flow-panel__play-grid">
              <span>
                <em>阶段</em>
                <strong>{{ livePlay.phaseIndex + 1 }}/{{ livePlay.totalPhases }}</strong>
                <small>{{ livePlay.phaseName }}</small>
              </span>
              <span>
                <em>强度</em>
                <strong>{{ livePlay.intensity }}/{{ livePlay.ceiling }}</strong>
                <small>{{ playIntensityPct.toFixed(1) }}%</small>
              </span>
              <span>
                <em>{{ playThresholdContextLabel }}</em>
                <strong>{{ playThresholdContextHeadline }}</strong>
                <small>{{ playThresholdContextNote }}</small>
              </span>
            </div>
            <div class="flow-panel__play-meter">
              <span :style="{ width: playIntensityPct + '%' }"></span>
            </div>
            <div class="flow-panel__play-status" :data-tone="playThresholdTone" :title="playThresholdText">
              <strong>{{ playSensorHeadline }}</strong>
              <span>{{ playRawGapSummary }}</span>
            </div>
            <div v-if="playUsesPressureLoop" class="flow-panel__stop-map" :data-tone="playThresholdTone">
              <div class="flow-panel__stop-map-head">
                <span>停止线</span>
                <strong>{{ playStopRawHeadline }}</strong>
                <em>{{ playCriticalFormula }}</em>
              </div>
              <div class="play-running__stop-track" aria-hidden="true">
                <span class="play-running__stop-baseline" :style="{ left: playThresholdTrackBaselinePct + '%' }"></span>
                <span class="play-running__stop-current" :data-tone="playThresholdTone" :style="{ width: playThresholdTrackCurrentPct + '%' }"></span>
                <span class="play-running__stop-marker" :data-tone="playStopGuideTone" :data-overflow="playThresholdTrackOverflow" :style="{ left: playThresholdTrackStopPct + '%' }"></span>
              </div>
            </div>
            <div class="flow-panel__tunables">
              <label class="flow-panel__tunable">
                <span>目标强度</span>
                <div class="play-running__sliderrow">
                  <input class="play-running__slider" type="range" min="0" :max="Math.max(1, engineParams.ceiling)" step="1" v-model.number="engineParams.intent" :style="rangeVisualStyle(engineParams.intent, 0, Math.max(1, engineParams.ceiling), '#34c79a', '#2d8cff')" @input="schedulePlayConfig({ intentTarget: engineParams.intent })" />
                  <i class="tunable__num">{{ engineParams.intent }}/{{ engineParams.ceiling }}</i>
                </div>
              </label>
              <label class="flow-panel__tunable">
                <span>停止阈值</span>
                <div class="play-running__sliderrow">
                  <input class="play-running__slider" type="range" min="0" max="100" step="0.00001" v-model.number="engineParams.crit" :style="rangeVisualStyle(engineParams.crit, 0, 100, '#ffb24b', '#dc5a60')" @input="schedulePlayConfig({ criticalPressure: engineParams.crit })" />
                  <i class="tunable__num">{{ engineParams.crit.toFixed(SENSOR_PERCENT_DIGITS) }}%</i>
                </div>
              </label>
            </div>
            <button type="button" class="flow-panel__advanced-toggle" :aria-expanded="playAdvancedOpen ? 'true' : 'false'" @click="playAdvancedOpen = !playAdvancedOpen">
              {{ playAdvancedOpen ? '收起高级回路' : '展开高级回路' }}
            </button>
            <transition name="play-running-advanced">
              <div v-if="playAdvancedOpen" class="flow-panel__advanced-grid">
                <label class="flow-panel__tunable">
                  <span>保持窗口</span>
                  <div class="play-running__sliderrow">
                    <input class="play-running__slider" type="range" min="0" max="8000" step="100" v-model.number="engineParams.holdMs" :style="rangeVisualStyle(engineParams.holdMs, 0, 8000, '#1d4ed8', '#7c3aed')" @input="schedulePlayConfig({ edgingHoldMs: engineParams.holdMs })" />
                    <i class="tunable__num">{{ playHoldWindowLabel }}</i>
                  </div>
                </label>
                <label class="flow-panel__tunable">
                  <span>停顿</span>
                  <div class="play-running__sliderrow">
                    <input class="play-running__slider" type="range" min="200" max="6000" step="100" v-model.number="engineParams.dwellMs" :style="rangeVisualStyle(engineParams.dwellMs, 200, 6000, '#0ea5e9', '#22c55e')" @input="schedulePlayConfig({ edgingDwellMs: engineParams.dwellMs })" />
                    <i class="tunable__num">{{ (engineParams.dwellMs/1000).toFixed(1) }}s</i>
                  </div>
                </label>
                <label class="flow-panel__tunable">
                  <span>追随速度</span>
                  <div class="play-running__sliderrow">
                    <input class="play-running__slider" type="range" min="1" max="60" step="0.1" v-model.number="engineParams.ramp" :style="rangeVisualStyle(engineParams.ramp, 1, 60, '#7c5cff', '#2d8cff')" @input="schedulePlayConfig({ intentRampRate: engineParams.ramp })" />
                    <i class="tunable__num">{{ engineParams.ramp.toFixed(1) }}/秒</i>
                  </div>
                </label>
                <label class="flow-panel__tunable">
                  <span>回传封顶</span>
                  <div class="play-running__sliderrow">
                    <input class="play-running__slider" type="range" min="0" max="255" step="1" v-model.number="engineParams.maxI" :style="rangeVisualStyle(engineParams.maxI, 0, 255, '#f97316', '#ef4444')" @input="schedulePlayConfig({ maxMotorIntensity: engineParams.maxI })" />
                    <i class="tunable__num">{{ engineParams.maxI }}/255</i>
                  </div>
                </label>
                <label class="flow-panel__tunable">
                  <span>慢爬速度</span>
                  <div class="play-running__sliderrow">
                    <input class="play-running__slider" type="range" min="0" max="20" step="0.1" v-model.number="engineParams.gradual" :style="rangeVisualStyle(engineParams.gradual, 0, 20, '#10b981', '#22c55e')" @input="schedulePlayConfig({ gradualIncrease: engineParams.gradual })" />
                    <i class="tunable__num">{{ engineParams.gradual.toFixed(1) }}/秒</i>
                  </div>
                </label>
                <label class="flow-panel__tunable">
                  <span>感应灵敏</span>
                  <div class="play-running__sliderrow">
                    <input class="play-running__slider" type="range" min="0.1" max="3" step="0.01" v-model.number="engineParams.sensitivity" :style="rangeVisualStyle(engineParams.sensitivity, 0.1, 3, '#a855f7', '#6366f1')" @input="schedulePlayConfig({ sensitivity: engineParams.sensitivity })" />
                    <i class="tunable__num">{{ engineParams.sensitivity.toFixed(2) }}x</i>
                  </div>
                </label>
              </div>
            </transition>
          </div>
        </section>

        <section v-if="activeFlowPanel === 'sensor'" class="flow-panel__pane" data-panel="sensor">
          <div class="flow-panel__head">
            <span>体感感应</span>
            <strong>{{ cockpitSensorSummary }}</strong>
            <em>{{ sensorRefreshLabel }}</em>
            <button type="button" class="flow-panel__close" aria-label="关闭体感感应面板" @click="closeFlowPanel('sensor')">×</button>
          </div>
          <div class="flow-panel__sensor-console">
            <label class="flow-panel__sensor-channel sensor-scale" :data-overflow="sensorOverflow(liveDisplay.sp, maxScaleSp)">
              <div class="sensor-battery-card__gauge" aria-hidden="true">
                <span class="sensor-battery-card__cap"></span>
                <span class="sensor-battery-card__shell">
                  <span class="sensor-battery-card__ticks"></span>
                  <span class="sensor-battery-card__fill" :style="{ transform: `scaleY(${sensorBatteryMeters[0]?.scale || 0})` }"></span>
                </span>
              </div>
              <div class="flow-panel__sensor-channel-body">
                <div class="sensor-scale__row">
                  <div class="sensor-scale__heading">
                    <span class="sensor-scale__name">气压</span>
                    <small>原始 {{ formatSensorValue(liveDisplay.sp) }} · 上限 {{ formatSensorValue(maxScaleSp) }}</small>
                  </div>
                  <div class="sensor-scale__pills">
                    <span class="sensor-scale__pill">{{ sensorPercentLabel(liveDisplay.sp, maxScaleSp) }}</span>
                    <span v-if="sensorOverflow(liveDisplay.sp, maxScaleSp)" class="sensor-scale__pill sensor-scale__pill--warn">超限</span>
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
                    @click.prevent="applySensorScalePreset('sp', preset.value)"
                  >
                    {{ preset.label }}
                  </button>
                </div>
              </div>
            </label>

            <label class="flow-panel__sensor-channel sensor-scale" :data-overflow="sensorOverflow(liveDisplay.tt, maxScaleTt)">
              <div class="sensor-battery-card__gauge" aria-hidden="true">
                <span class="sensor-battery-card__cap"></span>
                <span class="sensor-battery-card__shell">
                  <span class="sensor-battery-card__ticks"></span>
                  <span class="sensor-battery-card__fill" :style="{ transform: `scaleY(${sensorBatteryMeters[1]?.scale || 0})` }"></span>
                </span>
              </div>
              <div class="flow-panel__sensor-channel-body">
                <div class="sensor-scale__row">
                  <div class="sensor-scale__heading">
                    <span class="sensor-scale__name">踮脚</span>
                    <small>原始 {{ formatSensorValue(liveDisplay.tt) }} · 上限 {{ formatSensorValue(maxScaleTt) }}</small>
                  </div>
                  <div class="sensor-scale__pills">
                    <span class="sensor-scale__pill">{{ sensorPercentLabel(liveDisplay.tt, maxScaleTt) }}</span>
                    <span v-if="sensorOverflow(liveDisplay.tt, maxScaleTt)" class="sensor-scale__pill sensor-scale__pill--warn">超限</span>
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
                    @click.prevent="applySensorScalePreset('tt', preset.value)"
                  >
                    {{ preset.label }}
                  </button>
                </div>
              </div>
            </label>

            <div class="flow-panel__sensor-trend" :data-live="sensorAlive ? 'true' : 'false'">
              <span>实时趋势</span>
              <strong>{{ sensorLiveAgeLabel }}</strong>
              <em v-if="playUsesPressureLoop" :data-tone="playStopGuideTone">{{ playStopRawSummary }}</em>
              <svg class="sensor-rail__spark" viewBox="0 0 100 24" preserveAspectRatio="none" aria-hidden="true"><polyline class="sensor-rail__spark--tt" :points="sparkPoints(ttHistory, maxScaleTt)" /><polyline class="sensor-rail__spark--sp" :points="sparkPoints(spHistory, maxScaleSp)" /></svg>
            </div>
          </div>
        </section>

        <section v-if="activeFlowPanel === 'safety'" class="flow-panel__pane" data-panel="safety">
          <div class="flow-panel__head">
            <span>小念安全上限</span>
            <strong>{{ cockpitSafetySummary }}</strong>
            <em>{{ cockpitSafetyMeta }}</em>
            <button type="button" class="flow-panel__close" aria-label="关闭安全上限面板" @click="closeFlowPanel('safety')">×</button>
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
            <p class="ceiling-drop__note">全局优先级最高：小念、酒馆、本地玩法和试运行都会遵守这条上限。</p>
          </div>
        </section>

        <section v-if="activeFlowPanel === 'commands'" class="flow-panel__pane" data-panel="commands">
          <div class="flow-panel__head">
            <span>指令轨迹</span>
            <strong>{{ commandPanelSummary }}</strong>
            <em>{{ commandPanelMeta }}</em>
            <button type="button" class="flow-panel__close" aria-label="关闭指令轨迹面板" @click="closeFlowPanel('commands')">×</button>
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
          <p v-else class="flow-panel__empty">还没有设备指令。对话、试运行、玩法或酒馆桥接触发后会在这里出现。</p>
        </section>
      </section>
    </transition>

    <div v-if="!welcomeCoverOpen && (!setupHeroCompact || setupHeroLoading)" ref="heroGlassRootRef" class="hero-glass-stage">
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
                <p>正在同步设备、模型和安全上限；这几秒先不把页面当成离线状态。</p>
              </div>
              <div class="hero-compact__chips" aria-label="读取中">
                <span class="hero-compact__chip" data-state="info">读取设备</span>
                <span class="hero-compact__chip" data-state="info">同步模型</span>
              </div>
            </div>
          </template>
          <template v-else-if="setupHeroCompact">
            <div class="hero-compact">
              <div class="hero-compact__copy">
                <div class="hero-guide__kicker">READY</div>
                <h2>设备已接入<span class="hero-tag">{{ heroTagText }}</span></h2>
                <p>{{ setupHeroCompactHint }}</p>
              </div>
              <div class="hero-compact__chips" aria-label="当前状态">
                <span class="hero-compact__chip" data-state="ok">在线 {{ onlineCount }} 台</span>
                <span class="hero-compact__chip" :data-state="readiness.strictAuditPass ? 'ok' : 'warn'">{{ strictAuditChipText }}</span>
                <span class="hero-compact__chip" :data-state="aiConfigReady ? 'ok' : 'warn'">模型{{ aiConfigStatusText }}</span>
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
                  <span class="metric-tile__label">设备验证</span>
                  <span class="metric-tile__status">{{ metricLabel(2) }}</span>
                </div>
                <strong>{{ readiness.strictAuditPass ? '通过' : strictAuditMetricText }}</strong>
                <em>{{ metricHint(2) }}</em>
              </div>
              <div class="metric-tile" :data-state="metricTone(3)">
                <div class="metric-tile__head">
                  <span class="metric-tile__label">剧情模型</span>
                  <span class="metric-tile__status">{{ metricLabel(3) }}</span>
                </div>
                <strong>{{ aiConfigStatusText }}</strong>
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

    <section v-if="!welcomeCoverOpen && provisionExpanded" id="provision-flow" class="setup-provision">
      <ProvisionWizardView
        embedded
        :theme="effectiveTheme"
        @collapse="closeProvision"
        @provisioned="handleProvisioned"
        @return-to-access="handleProvisioned"
      />
    </section>

    <main v-if="!welcomeCoverOpen" class="console-grid console-grid--chat-first">
      <section id="setup-chat-card" class="console-card console-card--chat">
        <div class="console-card__head">
          <div>
            <div class="console-card__eyebrow">DEVICE COMPANION</div>
            <h2>设备精灵</h2>
          </div>
          <div class="head-actions">
            <el-tag :type="aiConfigReady ? 'success' : 'warning'" effect="plain" round>
              {{ aiConfigReady ? '在线 · 就绪' : (aiConfigNeedsSync ? '请先同步模型' : '请先保存模型') }}
            </el-tag>
            <button type="button" class="tavern-entry-button" aria-label="打开酒馆" @click="handleSillyTavernEntry">
              <small>STORY</small>
              <span>打开酒馆</span>
            </button>
          </div>
        </div>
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
            <button type="button" class="sensor-strip__button sensor-strip__button--proactive" :data-active="proactiveCompanionEnabled ? 'true' : 'false'" :disabled="!aiConfigReady || !chatConsentAccepted || !activeDevice?.connected || proactiveCompanionBusy" :title="proactiveCompanionTitle" @click="toggleProactiveCompanion">
              {{ proactiveCompanionButtonText }}
            </button>
            <span class="play-strip__autopilot-status" :data-tone="autoPilotBindingTone" :title="autoPilotStatusHint">
              {{ autoPilotSenseLabel }}
            </span>
            <span class="play-strip__autopilot-status play-strip__autopilot-status--proactive" :data-tone="proactiveCompanionTone" :title="proactiveCompanionTitle">
              {{ proactiveCompanionStatusText }}
            </span>
          </div>
        </div>

        <div v-if="legacyPagePanelsVisible && livePlay.running" class="play-running" :data-loop="livePlay.looping">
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
            <span class="play-running__mode-chip">设备 {{ playRuntimeDeviceLabel }}</span>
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
        <div v-if="!chatConsentAccepted" class="chat-consent-card">
          <span>小念已待命</span>
          <strong>使用对话前，请先确认安全和免责声明。</strong>
          <p>小念可能根据剧情、语音、酒馆、屏幕内容或传感器状态建议设备动作；所有输出会经过安全上限和急停，但你仍需要确认设备属于你、场景合法合规、参与者明确同意，并先低强度试运行。</p>
          <div class="chat-consent-card__rules">
            <span>非医疗或法律建议</span>
            <span>不适请立即暂停</span>
            <span>屏幕观察需主动授权</span>
            <span>密钥不回显</span>
          </div>
          <label class="chat-consent-card__check">
            <input v-model="chatConsentChecked" type="checkbox" :disabled="chatConsentCountdownActive" />
            <span>我已知晓并同意以上规则，再进入小念对话。</span>
          </label>
          <div class="chat-empty__actions">
            <button type="button" :disabled="!chatConsentChecked || chatConsentCountdownActive" @click="acceptChatConsent">
              {{ chatConsentCountdownActive ? `请先阅读 ${chatConsentRemainingSeconds}s` : '我已知晓，进入对话' }}
            </button>
            <button type="button" @click="openWelcomePanel('bridge')">配置模型</button>
            <button type="button" @click="welcomeCoverOpen = true">查看完整引导</button>
          </div>
        </div>

        <template v-else>
          <div class="chat-thread" ref="chatThreadRef">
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
        </template>
      </section>

      <section v-if="legacyPagePanelsVisible" id="bridge-config-card" class="console-card console-card--bridge">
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
          <p class="bridge-section__hint" v-if="!bridge?.reachable">酒馆未启动。设备精灵与设备控制不受影响，可在「设备精灵」卡中正常对话与试运行。</p>
          <p class="bridge-section__hint" v-else>酒馆桥接插件在线；这里承接设备状态与模型配置，剧情会在酒馆内继续。</p>
        </div>

        <div class="bridge-divider" aria-hidden="true"></div>

        <div class="bridge-section" id="ai-config-card">
          <h3 class="bridge-section__title">剧情模型（设备精灵）</h3>
          <p class="bridge-section__hint">设备精灵与酒馆共用您保存的模型配置；密钥只写入本机，不在页面回显。</p>
          <div v-if="!showAiConfigForm" class="model-summary" role="status" aria-label="当前剧情模型配置">
            <div class="model-summary__main">
              <span>当前模型</span>
              <strong>{{ aiModelSummary }}</strong>
              <em>模型密钥已保存，页面不显示密钥内容。</em>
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
            <el-input v-model="aiForm.apiKey" type="password" show-password :placeholder="aiKeyPlaceholder" @input="markAiDirty" />
            <el-input v-if="selectedAiProvider.baseUrlField" v-model="aiForm.baseUrl" placeholder="兼容接口地址" @input="markAiDirty" />
          </div>
          <div class="bridge-section__actions bridge-section__actions--row">
            <span class="bridge-section__hint">{{ aiConfigHelperText }}</span>
            <el-button v-if="showAiConfigForm" type="primary" :loading="busy === 'save-ai'" @click="saveAiConfig">保存配置</el-button>
            <el-button v-if="showAiConfigForm && aiConfigReady && !aiFormDirty" plain @click="aiConfigExpanded = false">收起</el-button>
          </div>
        </div>

      </section>


    </main>

    <div v-if="legacyPagePanelsVisible" class="setup-info-grid">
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
import { Check, Monitor, Connection, Moon, Operation, Reading, Refresh, Sunny, VideoPause, VideoPlay } from '@element-plus/icons-vue'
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
  { id: 'sp-tight', label: '握紧', summary: '握紧预演', description: '把气压感应拉到偏高位置，适合模拟突然收紧。', kind: 'sphincterPressure', value: 75, busyKey: 'sp-up' },
  { id: 'sp-relax', label: '放松', summary: '放松预演', description: '把气压感应降到低位，适合模拟从紧绷回落。', kind: 'sphincterPressure', value: 8, busyKey: 'sp-relax' },
  { id: 'tt-up', label: '抬升', summary: '抬升预演', description: '把踮脚感应拉到偏高位置，适合模拟踮脚发力。', kind: 'tiptoePressure', value: 72, busyKey: 'tt-up' },
  { id: 'tt-down', label: '落脚', summary: '落脚预演', description: '把踮脚感应降到低位，适合模拟从抬脚回到静止。', kind: 'tiptoePressure', value: 5, busyKey: 'tt-down' },
  { id: 'dual', label: '双路联动', summary: '双路预演', description: '同时拉高两路感应，适合验证联动玩法与自动闭环。', kind: 'both', value: 80, busyKey: 'dual' },
]
const checkIcon = Check
const chatDraft = ref('')
const chatSending = ref(false)
type ChatMessage = { role: 'user' | 'assistant' | 'system'; content: string }
const chatMessages = ref<ChatMessage[]>([])
const proactiveCompanionEnabled = ref(false)
const proactiveCompanionBusy = ref(false)
const proactiveCompanionNextAt = ref(0)
const proactiveCompanionFireCount = ref(0)
const basePlays = ref<Array<{ id: string; title: string; tag?: string; summary?: string; deviceMap?: any }>>([])
let basePlaysLoaded = false
let basePlaysRequest: Promise<void> | null = null
const selectedPlayId = ref('')
const selectedPlay = computed(() => basePlays.value.find((play) => play.id === selectedPlayId.value) || basePlays.value[0] || null)
const selectedPlayBusy = computed(() => !!selectedPlay.value && busy.value === 'play-' + selectedPlay.value.id)
const sensorBusy = ref<string>('')
const selectedSensorPresetId = ref(SENSOR_SIMULATION_PRESETS[0].id)
const sensorSnapshot = ref<{ sphincterPressure: number; tiptoePressure: number; lastUpdateAt: number } | null>(null)
let sensorPollTimer: number | null = null
let sensorSnapshotRequest: Promise<void> | null = null

const playBusyId = ref('')
const chatThreadRef = ref<HTMLElement | null>(null)
const deviceCommands = ref<Array<{ id: string; timestamp: string; source: string; deviceId: string; action: string; params: Record<string, any>; transport: string; status: string; note?: string }>>([])
const deviceCommandStats = ref<{ deviceId: string; stats: any } | null>(null)
let deviceCommandsRequest: Promise<void> | null = null
let deviceCommandsRequestId = ''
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
const PROACTIVE_COMPANION_DISPLAY = '小念主动靠近：随机时间主动回合。'
const SETUP_WELCOME_COVER_EVENT = 'cp:setup-welcome-cover'
const AUTO_SENSOR_TRIGGER_PATTERNS = [
  /自动[·・]传感器实时读数变化触发/,
  /sensor\s*读数刚变了/i,
  /体感信号刚变了/,
  /实时读数已变化，请按当前状态推进剧情/,
]
const PROACTIVE_COMPANION_PATTERNS = [
  /小念主动回合/,
  /用户暂时没有发消息/,
]

function normalizeUtilityPromptDisplay(value: unknown): string {
  const text = String(value ?? '').trim()
  if (PROACTIVE_COMPANION_PATTERNS.some((pattern) => pattern.test(text))) return PROACTIVE_COMPANION_DISPLAY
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
  const rawContent = String(message?.content ?? '')
  if (role === 'user' && PROACTIVE_COMPANION_PATTERNS.some((pattern) => pattern.test(rawContent))) {
    return { role: 'system', content: PROACTIVE_COMPANION_DISPLAY }
  }
  const content = role === 'user'
    ? rawContent
    : sanitizeNarrativeDisplay(rawContent)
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
    const message = `${context}设备指令已落地：${okCount}/${outputs.length}`
    chatMessages.value.push({ role: 'system', content: message })
    ElMessage.success(message)
    return
  }
  const firstError = commandResultErrorText(failed[0])
  const message = okCount > 0
    ? `${context}设备指令部分落地：成功 ${okCount}，失败 ${failed.length}${firstError ? `（${firstError}）` : ''}`
    : `${context}剧情已生成，但设备指令未落地${firstError ? `：${firstError}` : ''}`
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
  if (route === 'director') return '小念导演'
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
  if (deviceCommandsRequest && deviceCommandsRequestId === deviceId) return deviceCommandsRequest
  const request = (async () => {
    try {
      const query = new URLSearchParams({ limit: '40' })
      if (deviceId) query.set('deviceId', deviceId)
      const res: any = await fetchJson('/api/device-spirit/commands?' + query.toString())
      if (Array.isArray(res?.commands)) deviceCommands.value = res.commands
      deviceCommandStats.value = res?.stats && typeof res.stats === 'object' ? { deviceId, stats: res.stats } : null
    } catch (_) { /* best-effort */ }
  })()
  deviceCommandsRequest = request
  deviceCommandsRequestId = deviceId
  await request
  if (deviceCommandsRequest === request) {
    deviceCommandsRequest = null
    deviceCommandsRequestId = ''
  }
}

const summary = ref<any>(null)
let summaryRequest: Promise<any> | null = null
const loading = ref(true)
const busy = ref('')
type SillyTavernInstallMode = 'managed' | 'offline'
type SillyTavernInstallProgress = {
  active: boolean
  recovering: boolean
  taskId: string
  mode: SillyTavernInstallMode | ''
  phase: 'idle' | 'preflight' | 'acquisition' | 'verification' | 'dependencies' | 'plugin' | 'complete' | 'failed'
  percent: number
  message: string
  startedAt: string
  finishedAt: string
  expiresAt: string
  code: string
  restartRequired: boolean
  resultMessage: string
}
const IDLE_SILLYTAVERN_PROGRESS: SillyTavernInstallProgress = {
  active: false,
  recovering: false,
  taskId: '',
  mode: '',
  phase: 'idle',
  percent: 0,
  message: '当前没有安装任务',
  startedAt: '',
  finishedAt: '',
  expiresAt: '',
  code: '',
  restartRequired: false,
  resultMessage: '',
}
const sillyTavernInstallStatus = ref<any>(null)
const sillyTavernInstallProgress = ref<SillyTavernInstallProgress>({ ...IDLE_SILLYTAVERN_PROGRESS })
const sillyTavernInstallMode = ref<SillyTavernInstallMode>('managed')
const sillyTavernInstallError = ref('')
const sillyTavernInstallFailureCode = ref('')
const sillyTavernRestartRequired = ref(false)
let sillyTavernProgressTimer: number | null = null
let sillyTavernProgressPolling = false
let sillyTavernProgressGeneration = 0
let sillyTavernInstallStatusGeneration = 0
let sillyTavernProgressAuthoritySequence = 0
let sillyTavernProgressAppliedAuthority = 0
let sillyTavernProgressRequest: {
  generation: number
  authority: number
  controller: AbortController
  promise: Promise<void>
} | null = null
let sillyTavernInstallStatusRequest: {
  generation: number
  lifecycleGeneration: number
  authority: number
  controller: AbortController
} | null = null
let sillyTavernProvisionGeneration = 0
let sillyTavernProvisionRequest: {
  generation: number
  lifecycleGeneration: number
  authority: number
  controller: AbortController
} | null = null
let sillyTavernInstallLifecycleGeneration = 0
let sillyTavernInstallLifecycleActive = true
const pageError = ref('')
const notice = ref<{ text: string; type: 'success' | 'warning' | 'info' | 'error' }>({ text: '', type: 'info' })
const welcomeCoverOpen = ref(true)
const viewportLabel = ref('--')
const welcomeConsentAccepted = ref(false)
const welcomeLegalOpen = ref(false)
const welcomeLegalRead = ref(false)
const welcomeLegalSessionKey = ref(0)
const welcomeLegalStartedAt = ref(Date.now())
const chatConsentChecked = ref(false)
const chatConsentAccepted = ref(false)
const readGateClock = ref(Date.now())
const welcomeLegalUnlockAt = ref(0)
const welcomeLegalRevealDoneAt = ref(0)
const chatConsentUnlockAt = ref(0)
const legacyPagePanelsVisible = false
const setupPageRef = ref<HTMLElement | null>(null)
const liquidGlassActive = ref(false)
const cockpitGlassActive = ref(false)
const flowDashboardRef = ref<HTMLElement | null>(null)
const flowPanelRef = ref<HTMLElement | null>(null)
const flowPanelStickyTop = ref(104)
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
const headerRefreshing = ref(false)
const themeTransitionActive = ref(false)
const themeTransitionTarget = ref<ThemeMode>(effectiveTheme.value)
const themeTransitionKey = ref(0)
const WELCOME_LEGAL_LINES = [
  '请逐字阅读确认',
  '设备使用安全与责任声明',
  '一、仅成年人，在合法、自愿、明确同意的场景中使用。',
  '二、只连接有权控制的设备；先设上限，随时可暂停或急停。',
  '三、屏幕观察、语音识别、模型调用默认关闭；启用前请知晓范围。',
  '四、密钥本地保存；如有不适、异常或同意撤回，应立即停止。',
  '五、继续使用即表示已阅读并自行承担法律、健康与设备安全责任。',
]
const WELCOME_LEGAL_HEADLINE_COUNT = 2
const WELCOME_LEGAL_MIN_READ_MS = 5_000
const WELCOME_LEGAL_CLOCK_MS = 16
const WELCOME_LEGAL_CHAR_ANIMATION_MS = 4
const WELCOME_LEGAL_CHAR_GAP_MS = 0
const WELCOME_LEGAL_LINE_PAUSE_MS = 6
const WELCOME_LEGAL_BODY_CHAR_MS = 14
const WELCOME_LEGAL_TITLE_SETTLE_MS = 200
const WELCOME_LEGAL_PUNCTUATION_PAUSE_MS = 4
const WELCOME_LEGAL_MIN_COMPOSE_MS = 40
const WELCOME_LEGAL_PINYIN: Record<string, string> = {
  使: 'shi', 用: 'yong', 前: 'qian', 必: 'bi', 须: 'xu', 确: 'que', 认: 'ren',
  安: 'an', 全: 'quan', 同: 'tong', 意: 'yi', 与: 'yu', 责: 'ze', 任: 'ren', 边: 'bian', 界: 'jie',
  仅: 'jin', 限: 'xian', 成: 'cheng', 年: 'nian', 人: 'ren', 在: 'zai', 明: 'ming', 持: 'chi', 续: 'xu', 且: 'qie',
  当: 'dang', 地: 'di', 法: 'fa', 律: 'lv', 规: 'gui', 和: 'he', 平: 'ping', 台: 'tai', 则: 'ze', 允: 'yun', 许: 'xu',
  的: 'de', 场: 'chang', 景: 'jing', 中: 'zhong', 只: 'zhi', 连: 'lian', 接: 'jie', 你: 'ni', 有: 'you', 权: 'quan',
  控: 'kong', 制: 'zhi', 设: 'she', 备: 'bei', 何: 'he', 输: 'shu', 出: 'chu', 都: 'dou', 可: 'ke', 被: 'bei',
  随: 'sui', 时: 'shi', 暂: 'zan', 停: 'ting', 或: 'huo', 急: 'ji',
  小: 'xiao', 念: 'nian', 酒: 'jiu', 馆: 'guan', 玩: 'wan', 语: 'yu', 音: 'yin', 屏: 'ping', 幕: 'mu', 理: 'li', 解: 'jie',
  不: 'bu', 会: 'hui', 越: 'yue', 过: 'guo', 先: 'xian', 经: 'jing', 上: 'shang', 冷: 'leng', 却: 'que', 保: 'bao', 护: 'hu',
  遵: 'zun', 守: 'shou', 准: 'zhun', 观: 'guan', 察: 'cha', 默: 'mo', 关: 'guan', 闭: 'bi', 主: 'zhu', 动: 'dong', 授: 'shou',
  模: 'mo', 型: 'xing', 密: 'mi', 钥: 'yao', 本: 'ben', 存: 'cun', 框: 'kuang', 回: 'hui', 显: 'xian',
  请: 'qing', 自: 'zi', 行: 'xing', 选: 'xuan', 择: 'ze', 合: 'he', 服: 'fu', 务: 'wu', 口: 'kou',
  工: 'gong', 具: 'ju', 构: 'gou', 医: 'yi', 疗: 'liao', 证: 'zheng', 首: 'shou', 次: 'ci', 入: 'ru',
  低: 'di', 强: 'qiang', 度: 'du', 试: 'shi', 运: 'yun', 并: 'bing', 立: 'li', 即: 'ji', 止: 'zhi',
  一: 'yi', 二: 'er', 三: 'san', 四: 'si', 五: 'wu', 六: 'liu', 者: 'zhe', 应: 'ying', 为: 'wei', 完: 'wan',
  民: 'min', 事: 'shi', 能: 'neng', 力: 'li', 愿: 'yuan', 均: 'jun', 识: 'shi', 别: 'bie', 调: 'diao', 启: 'qi',
  清: 'qing', 楚: 'chu', 知: 'zhi', 晓: 'xiao', 采: 'cai', 集: 'ji', 范: 'fan', 围: 'wei', 个: 'ge', 信: 'xin',
  息: 'xi', 由: 'you', 管: 'guan', 如: 'ru', 现: 'xian', 适: 'shi', 异: 'yi', 常: 'chang', 误: 'wu', 触: 'chu',
  撤: 'che', 断: 'duan', 开: 'kai', 继: 'ji', 表: 'biao', 示: 'shi', 已: 'yi', 阅: 'yue', 读: 'du', 承: 'cheng',
  担: 'dan', 相: 'xiang', 健: 'jian', 康: 'kang',
}
type WelcomeLegalTypedChar = {
  text: string
  pinyin: string
  pinyinLetters: string[]
  pinyinLetterOffsets: number[]
  pinyinLetterDurations: number[]
  startMs: number
  pinyinDuration: number
  pinyinDelayMs: number
  charDelayMs: number
  cursorDelayMs: number
  cursorDurationMs: number
  doneMs: number
}
function welcomeLegalPinyinBaseMs(pinyinLength: number) {
  if (pinyinLength <= 2) return 8
  if (pinyinLength === 3) return 11
  if (pinyinLength === 4) return 15
  return 19
}
function welcomeLegalPinyinSettleMs(pinyinLength: number) {
  if (!pinyinLength) return 0
  if (pinyinLength <= 2) return 3
  if (pinyinLength === 3) return 5
  if (pinyinLength === 4) return 8
  return 10
}
function buildWelcomeLegalPinyinTiming(pinyin: string, glyph: string) {
  const letters = Array.from(pinyin)
  const pinyinLength = letters.length
  const baseMs = welcomeLegalPinyinBaseMs(pinyinLength)
  const glyphCode = glyph.codePointAt(0) || 0
  let cursorMs = 0
  const offsets: number[] = []
  const durations = letters.map((letter, idx) => {
    offsets.push(cursorMs)
    const letterCode = letter.codePointAt(0) || 0
    const rhythm = ((glyphCode + letterCode + idx * 7) % 7) - 3
    const breathing = idx === pinyinLength - 1 ? Math.min(13, pinyinLength * 2) : 0
    const duration = Math.max(8, baseMs + rhythm + breathing)
    cursorMs += duration
    return duration
  })
  return {
    offsets,
    durations,
    totalMs: cursorMs + welcomeLegalPinyinSettleMs(pinyinLength),
  }
}
let welcomeLegalRevealCursorMs = 0
const welcomeLegalTypedLines = WELCOME_LEGAL_LINES.map((text, lineIdx) => {
  const chars: WelcomeLegalTypedChar[] = []
  const bodyLine = lineIdx >= WELCOME_LEGAL_HEADLINE_COUNT
  if (!bodyLine) {
    return {
      text,
      chars,
      startMs: 0,
    }
  }
  if (lineIdx === WELCOME_LEGAL_HEADLINE_COUNT) {
    welcomeLegalRevealCursorMs = Math.max(welcomeLegalRevealCursorMs, WELCOME_LEGAL_TITLE_SETTLE_MS)
  }
  for (const char of Array.from(text)) {
    const startMs = welcomeLegalRevealCursorMs
    const pinyin = WELCOME_LEGAL_PINYIN[char] || ''
    const pinyinLetters = Array.from(pinyin)
    const punctuationPause = /[，。；、：；,.]/.test(char) ? WELCOME_LEGAL_PUNCTUATION_PAUSE_MS : 0
    const pinyinTiming = buildWelcomeLegalPinyinTiming(pinyin, char)
    const pinyinDuration = pinyin ? Math.max(WELCOME_LEGAL_MIN_COMPOSE_MS, pinyinTiming.totalMs) : 0
    const duration = pinyin
      ? pinyinDuration + WELCOME_LEGAL_CHAR_ANIMATION_MS + WELCOME_LEGAL_CHAR_GAP_MS
      : WELCOME_LEGAL_BODY_CHAR_MS
    chars.push({
      text: char,
      pinyin,
      pinyinLetters,
      pinyinLetterOffsets: pinyinTiming.offsets,
      pinyinLetterDurations: pinyinTiming.durations,
      startMs,
      pinyinDuration,
      pinyinDelayMs: startMs,
      charDelayMs: pinyin ? startMs + pinyinDuration : startMs,
      cursorDelayMs: startMs,
      cursorDurationMs: duration,
      doneMs: startMs + duration,
    })
    welcomeLegalRevealCursorMs = startMs + duration + punctuationPause
  }
  const startMs = welcomeLegalRevealCursorMs
  welcomeLegalRevealCursorMs += WELCOME_LEGAL_LINE_PAUSE_MS
  return {
    text,
    chars,
    startMs,
  }
})
const WELCOME_LEGAL_REVEAL_MS = welcomeLegalRevealCursorMs + WELCOME_LEGAL_BODY_CHAR_MS
const CHAT_CONSENT_MIN_READ_MS = 3_000
const themeToggleTitle = computed(() => `切换到${effectiveTheme.value === 'dark' ? '浅色' : '深色'}显示`)

let timer: number | null = null
let readGateTimer: number | null = null
let liquidGlassRebuildTimer: number | null = null
let themeTransitionApplyTimer: number | null = null
let themeTransitionDoneTimer: number | null = null
let liquidGlassRequest = 0
let heroPointerFrame: number | null = null
let pendingHeroPointer: { x: number; y: number } | null = null
let liquidGlassInstances: Array<{ destroy: () => void }> = []
let themeObserver: MutationObserver | null = null
const SUMMARY_POLL_INTERVAL_MS = 5000
const SENSOR_FALLBACK_POLL_INTERVAL_MS = 2000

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
  const bridgeFiles = bridge.value?.sillyTavern?.pluginFiles || {}
  const installFiles = sillyTavernInstallStatus.value?.pluginFiles || {}
  return (!!bridgeFiles.server && !!bridgeFiles.ui) || (!!installFiles.server && !!installFiles.ui)
})
const sillyTavernBridgeReady = computed(() => !!readiness.value.bridgeReachable || !!bridge.value?.reachable)
const sillyTavernManagedAvailable = computed(() => sillyTavernInstallStatus.value?.acquisition?.managed?.available !== false)
const sillyTavernOfflineAvailable = computed(() => !!sillyTavernInstallStatus.value?.acquisition?.offline?.available)

// 机型档位：默认跟随检测结果，用户可改选（例如为另一台电脑准备安装）。
type MachineProfile = { key: string; label: string; platform: string; arch: string; bundleKey: string; recommended: boolean }
const machineProfiles = ref<MachineProfile[]>([])
const detectedMachineKey = ref('')
const machineProfileSupported = ref(true)
const selectedMachineProfile = ref('')

const detectedMachineLabel = computed(() => (
  machineProfiles.value.find((profile) => profile.key === detectedMachineKey.value)?.label || ''
))
// 选了非本机档位时要明确提示，避免用户以为改了这里就能改变本机安装结果。
const machineProfileIsOverridden = computed(() => (
  !!selectedMachineProfile.value
  && !!detectedMachineKey.value
  && selectedMachineProfile.value !== detectedMachineKey.value
))

async function loadMachineProfiles() {
  try {
    const response = await fetch('/api/install/machine-profiles', { cache: 'no-store' })
    const res: any = await response.json().catch(() => null)
    if (!response.ok || !res?.ok) return
    machineProfiles.value = Array.isArray(res?.profiles) ? res.profiles : []
    detectedMachineKey.value = String(res?.detectedKey || '')
    machineProfileSupported.value = res?.supported !== false
    // 默认选中检测到的档位；识别不出来时留空，交由后端在提交时报错说明。
    if (!selectedMachineProfile.value) selectedMachineProfile.value = detectedMachineKey.value
  } catch (_) {
    // 档位列表拉取失败不该阻断安装流程：留空即让后端按检测值处理。
    machineProfiles.value = []
  }
}

const sillyTavernOfficialGuideUrl = computed(() => String(
  sillyTavernInstallStatus.value?.acquisition?.official?.guideUrl
  || 'https://docs.sillytavern.app/installation/',
))
const sillyTavernInstallRunning = computed(() => busy.value === 'install-plugin' || sillyTavernInstallProgress.value.active)
const sillyTavernActionLocked = computed(() => sillyTavernInstallRunning.value || busy.value !== '')
const sillyTavernPrimaryBusy = computed(() => busy.value === 'open-st' || sillyTavernInstallRunning.value)
const sillyTavernPrimaryDisabled = computed(() => {
  if (sillyTavernInstallRunning.value) return true
  if (busy.value) return true
  return !sillyTavernPluginInstalled.value && !sillyTavernManagedAvailable.value
})
const sillyTavernPrimaryLabel = computed(() => {
  if (sillyTavernInstallRunning.value) return sillyTavernInstallProgress.value.message
  if (sillyTavernRestartRequired.value) return '重启后打开酒馆'
  if (sillyTavernBridgeReady.value) return '打开酒馆'
  if (sillyTavernPluginInstalled.value) return '启动并检查酒馆'
  return '一键准备酒馆'
})
const sillyTavernOfflineHint = computed(() => {
  const reason = String(sillyTavernInstallStatus.value?.acquisition?.offline?.reason || '').trim()
  if (reason) return `${reason}${sillyTavernOfflineAvailable.value ? '' : ' 系统不会静默改成联网下载。'}`
  return sillyTavernOfflineAvailable.value
    ? '只使用当前版本附带并校验通过的完整离线包。'
    : '当前版本没有附带完整离线包；不会静默改成联网下载。'
})
const sillyTavernInstallFeedbackVisible = computed(() => sillyTavernInstallProgress.value.phase !== 'idle' || !!sillyTavernInstallError.value)
const sillyTavernInstallModeLabel = computed(() => sillyTavernInstallMode.value === 'offline' ? '离线安装' : '自动准备')
const sillyTavernInstallTone = computed(() => {
  if (sillyTavernInstallError.value || sillyTavernInstallProgress.value.phase === 'failed') return 'danger'
  if (sillyTavernInstallProgress.value.phase === 'complete') return 'ok'
  return 'info'
})
const sillyTavernInstallProgressStyle = computed(() => ({
  width: `${Math.max(0, Math.min(100, Math.round(sillyTavernInstallProgress.value.percent || 0)))}%`,
}))
const sillyTavernInstallRecoveryHint = computed(() => {
  if (!sillyTavernInstallError.value) {
    if (sillyTavernInstallProgress.value.phase === 'complete') {
      return sillyTavernRestartRequired.value
        ? '更新已经写入；请重启现有酒馆，再从这里打开。'
        : '酒馆与桥接插件已经准备完成。'
    }
    return sillyTavernInstallProgress.value.active ? '可以留在当前页面，安装完成后会自动更新状态。' : ''
  }
  if (sillyTavernInstallFailureCode.value === 'OFFLINE_BUNDLE_UNAVAILABLE') return '可改用自动准备，或查看官方安装说明；系统不会偷偷联网。'
  if (sillyTavernInstallFailureCode.value === 'INSTALL_TIMEOUT') return '先等待后台任务安全结束并刷新状态，再决定是否重试。'
  if (/node(?:\.js)?/i.test(sillyTavernInstallError.value)) return '安装 Node.js 20 或更高版本后重新部署。'
  if (/space|disk|磁盘|空间/i.test(sillyTavernInstallError.value)) return '释放磁盘空间后重试；现有酒馆与用户数据不会被自动删除。'
  return '可重新部署、查看官方说明，或复制命令在终端查看完整过程。'
})
const bridgePanelTone = computed(() => {
  if (sillyTavernInstallError.value) return 'warn'
  if (sillyTavernBridgeReady.value) return 'ok'
  if (sillyTavernPluginInstalled.value) return 'warn'
  return 'idle'
})
const bridgePanelSummary = computed(() => {
  if (sillyTavernInstallRunning.value) return sillyTavernInstallProgress.value.message
  if (sillyTavernInstallError.value) return '部署未完成'
  if (sillyTavernRestartRequired.value) return '更新完成，等待重启'
  if (sillyTavernBridgeReady.value) return '酒馆 HUD 已接入'
  if (sillyTavernPluginInstalled.value) return '插件已部署，等待酒馆加载'
  return '一键准备酒馆'
})
const bridgePanelMeta = computed(() => {
  if (sillyTavernInstallRunning.value) return `${sillyTavernInstallModeLabel.value} · ${sillyTavernInstallProgress.value.percent}%`
  if (sillyTavernInstallError.value) return sillyTavernInstallRecoveryHint.value
  if (aiConfigReady.value && sillyTavernBridgeReady.value) return '模型与酒馆均可用'
  if (!aiConfigReady.value) return '还需要保存剧情模型'
  return '酒馆未在线'
})
const bridgeSetupHint = computed(() => {
  if (sillyTavernInstallError.value) return sillyTavernInstallRecoveryHint.value
  if (sillyTavernRestartRequired.value) return '插件更新已写入现有酒馆。请先重启酒馆，让 server plugin 加载本次更新。'
  if (sillyTavernBridgeReady.value) return '酒馆桥接插件在线；聊天页 HUD 会承接设备状态，设备精灵仍可在本页对话与试运行。'
  if (sillyTavernPluginInstalled.value) return '插件文件已就位。请启动或重启 SillyTavern，让 server plugin 加载后再打开酒馆。'
  return sillyTavernOfflineAvailable.value
    ? '可自动准备，也可使用已附带并校验的完整离线包；酒馆使用 8001，8000 保留给其他项目。'
    : '首次使用选择一键准备；没有离线包时会明确提示，绝不会静默切换来源。'
})
const aiConfig = computed(() => summary.value?.aiConfig || {})
const aiConfigNeedsSync = computed(() => aiConfig.value?.syncRequired === true)
const aiConfigSyncTarget = computed(() => String(aiConfig.value?.syncTarget || ''))
const aiConfigLocalOnly = computed(() => aiConfig.value?.source === 'local' && aiConfig.value?.reachable === false)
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
const canReuseLocalAiKey = computed(() => {
  if (String(aiForm.provider || '') !== String(aiConfig.value?.provider || '')) return false
  if (!aiConfig.value?.apiKeySaved) return false
  return aiConfig.value?.source !== 'sillytavern-pending-local'
})
const aiKeyPlaceholder = computed(() => canReuseLocalAiKey.value ? '模型密钥（留空沿用已保存）' : '模型密钥（必填）')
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
  const proactiveEnabled = proactiveCompanionEnabled.value || !!summaryStatus?.proactiveEnabled
  const restoredEnabled = !streamEnabled && !!summaryStatus?.enabled
  const active = streamEnabled || proactiveEnabled || autoPilotBusy.value || restoredEnabled
  const deviceId = String(
    (streamEnabled || proactiveEnabled || autoPilotBusy.value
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
    proactiveEnabled,
    busy: autoPilotBusy.value,
    restored: restoredEnabled && !autoPilotBusy.value,
    deviceId,
    device,
    deviceConnected: !!device?.connected,
    deviceName: String(device?.name || device?.nickname || deviceId || '当前设备'),
    fireCount: (streamEnabled || proactiveCompanionEnabled.value) ? autoPilotFireCount.value : Number(summaryStatus?.fireCount) || 0,
    proactiveFireCount: proactiveCompanionEnabled.value ? proactiveCompanionFireCount.value : Number(summaryStatus?.proactiveFireCount) || 0,
    nextProactiveAt: proactiveCompanionEnabled.value ? proactiveCompanionNextAt.value : Number(summaryStatus?.nextProactiveAt) || 0,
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
    label: activeDevice.value?.connected ? '手动待命' : '等待设备',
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
    if (runtimeAutoPilotStatus.value.proactiveEnabled && !runtimeAutoPilotStatus.value.enabled) return '小念主动待命'
    if (runtimeAutoPilotStatus.value.proactiveEnabled && runtimeAutoPilotStatus.value.enabled) return '体感与主动'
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
      return `${source.ownerText} 正在控制 ${source.deviceLabel || '当前设备'}，试运行、设备切换和自动闭环都会先让位给玩法会话。`
    }
    return `刷新后已识别到 ${source.ownerText} 仍绑定 ${source.deviceLabel || '当前设备'}；玩法流一恢复，这里会继续按该设备回放状态。`
  }
  if (source.kind === 'autopilot') {
    if (!source.deviceId) {
      return '自动闭环已开启，但后端暂未返回绑定设备；等待状态自愈重新绑定在线设备，期间先不要把这次运行当成有效输出测试。'
    }
    if (runtimeAutoPilotStatus.value.busy) {
      return `自动闭环正在重新锁定 ${source.deviceLabel || '当前设备'}，这段时间先禁止切换，避免体感信号和输出串台。`
    }
    if (runtimeAutoPilotStatus.value.restored) {
      return `刷新后已恢复自动闭环运行态；下一次有效体感信号会继续驱动 ${source.deviceLabel || '当前设备'} 推进剧情和设备输出。`
    }
    if (runtimeAutoPilotStatus.value.proactiveEnabled && !runtimeAutoPilotStatus.value.enabled) {
      const nextSeconds = Math.ceil(Math.max(0, Number(runtimeAutoPilotStatus.value.nextProactiveAt) - liveClock.value) / 1000)
      return `小念随机主动回合已交给后端运行，绑定 ${source.deviceLabel || '当前设备'}；${nextSeconds > 0 ? `约 ${nextSeconds} 秒后主动开口` : '正在等待下一次主动时机'}。`
    }
    return `当前由体感信号驱动小念控制 ${source.deviceLabel || '当前设备'}；已触发 ${runtimeAutoPilotStatus.value.fireCount} 次。`
  }
  if (source.kind === 'bridge') {
    return `${source.ownerText} 正在占用 ${source.deviceLabel || '设备'}。如果要在本页接管，请先停下外部桥接剧情或玩法。`
  }
  if (source.kind === 'external' || source.kind === 'panel') {
    return `${source.ownerText} 最近操作过 ${source.deviceLabel || '当前设备'}。当前页面的试运行、滑块和玩法会优先跟随实时运行态。`
  }
  if (!activeDevice.value?.connected) return '请先接入一台在线设备；接入后当前页面的试运行、剧情和传感器玩法都会落到它上面。'
  return `当前没有玩法、自动闭环或外部桥接占用；试运行、剧情触发和上限滑块都会直接控制 ${activeDevice.value?.name || activeDevice.value?.id || '当前设备'}。`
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
      latestNote: String(serverStats.latestNote || '最近一次设备指令来源').trim(),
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
      : String(latest?.note || '最近一次设备指令来源').trim(),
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
  if (aiConfigNeedsSync.value) return false
  const provider = String(aiConfig.value?.provider || '')
  const hasModel = String(aiConfig.value?.model || '').trim().length > 0
  const functionCalling = aiConfig.value?.functionCalling === true

  if (provider === 'custom') {
    return hasModel && String(aiConfig.value?.baseUrl || '').trim().length > 0 && !!aiConfig.value?.apiKeySaved && functionCalling
  }

  return hasModel && !!aiConfig.value?.apiKeySaved && functionCalling
})
const setupHeroLoading = computed(() => !summary.value && loading.value)
const setupHeroCompact = computed(() => !provisionExpanded.value && onlineCount.value > 0)
const strictAuditEvidence = computed(() => readiness.value.strictAuditEvidence || {})
const strictAuditChipText = computed(() => {
  if (readiness.value.strictAuditPass) return strictAuditEvidence.value.label || '设备验证已过'
  return strictAuditEvidence.value.label || '建议先试运行'
})
const strictAuditMetricText = computed(() => {
  if (readiness.value.strictAuditPass) return '通过'
  return strictAuditEvidence.value.output && !strictAuditEvidence.value.stop ? '待回停' : '待验证'
})
const strictAuditHint = computed(() => {
  if (strictAuditEvidence.value.hint) return String(strictAuditEvidence.value.hint)
  return readiness.value.strictAuditPass ? '已通过试运行' : '建议先做一次低风险试运行，并确认设备回停。'
})
const setupHeroCompactHint = computed(() => {
  if (aiConfigNeedsSync.value) return '设备已在线，剧情模型还需同步一次；保存后控制端与酒馆会使用同一份配置。'
  if (!aiConfigReady.value) return '设备在线了。下一步只需要保存剧情模型，然后就能让小念对话控设备；重新配网先收起来。'
  if (!readiness.value.strictAuditPass) return strictAuditHint.value
  return '设备和模型都准备好了。普通对话和自动闭环由小念自由推进；手动玩法由本地节奏接管。'
})
const aiConfigStatusText = computed(() => aiConfigNeedsSync.value ? '待同步' : (aiConfigLocalOnly.value && aiConfigReady.value ? '本机可用' : (aiConfigReady.value ? '已同步' : '待填写')))
const aiConfigTagType = computed(() => aiConfigReady.value ? 'success' : 'warning')
const aiConfigHelperText = computed(() => {
  if (aiConfigLocalOnly.value && !showAiConfigForm.value) return '剧情模型已在本机可用；启动酒馆后再次保存即可同步。'
  if (!showAiConfigForm.value) return '小念、酒馆 HUD、自动闭环和语音/屏幕能力共用这份模型配置。'
  if (aiConfigNeedsSync.value && aiConfigSyncTarget.value === 'sillytavern') {
    return '本地模型已保存；点击保存即可同步到酒馆，密钥留空会沿用本地配置。'
  }
  if (aiConfigNeedsSync.value && aiConfigSyncTarget.value === 'local') {
    return '酒馆已有模型；请重新填写密钥，保存后控制端与酒馆即可共用。'
  }
  if (canReuseLocalAiKey.value) return '模型密钥已安全保存；留空表示沿用同一服务的密钥。'
  return '请填写模型密钥；切换模型服务后不会沿用上一家的密钥。'
})
const coreControlReady = computed(() => readiness.value.deviceReady && aiConfigReady.value)
const overallReadyText = computed(() => {
  if (setupHeroLoading.value) return '读取中'
  if (coreControlReady.value) return '设备可用'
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
  { title: '接入设备', desc: '设备在线',             icon: Connection },
  { title: '设备验证', desc: '试运行 / 接入酒馆',       icon: Operation },
  { title: '剧情模型', desc: '密钥与模型',           icon: Reading },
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
  if (idx === 2) return strictAuditHint.value
  if (idx === 3) return aiConfigNeedsSync.value ? '请同步控制端与酒馆配置' : (aiConfigReady.value ? '模型与密钥已同步' : '请填写您的模型与密钥')
  return ''
}

function metricLabel(idx: number): string {
  const tone = metricTone(idx)
  if (tone === 'ok') return '已就绪'
  if (tone === 'warn') return '待处理'
  return '未启用'
}
const activeDeviceLocked = computed(() => livePlay.running || autoPilotEnabled.value || proactiveCompanionEnabled.value || autoPilotBusy.value || !!playBusyId.value)
const activeDeviceLockNote = computed(() => {
  if (livePlay.running) {
    return `玩法正在驱动 ${activeDevice.value?.name || activeDevice.value?.id || '当前设备'}，暂不允许切换，避免把旧会话串到新设备。`
  }
  if (autoPilotEnabled.value) {
    if (!String(autoPilotDeviceId.value || '').trim()) return '自动闭环已开启，正在重新绑定在线设备；完成后再切换设备。'
    return `自动闭环当前绑定 ${autoPilotDeviceName.value || activeDevice.value?.name || activeDevice.value?.id || '当前设备'}，切换已锁定，避免体感信号和输出串台。`
  }
  if (autoPilotBusy.value) return '自动闭环正在切换控制目标，请稍候。'
  if (playBusyId.value) return '玩法正在准备接管当前设备，请稍候再切换。'
  return '主页面所有试运行、剧情、自动闭环、传感器上限都将作用在这台设备。'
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
    setNotice(`自动闭环已继续绑定到设备 ${nextId}。`, 'info')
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
  aiForm.apiKey = ''
  markAiDirty()
}

function scrollToSection(id: string) {
  document.getElementById(id)?.scrollIntoView({ behavior: 'smooth', block: 'center' })
}

type FlowPanel = 'device' | 'bridge' | 'output' | 'sensor' | 'safety' | 'commands'
const FLOW_PANEL_ORDER: FlowPanel[] = ['device', 'bridge', 'output', 'sensor', 'safety', 'commands']
const FLOW_PANEL_LABELS: Record<FlowPanel, string> = {
  device: '设备',
  bridge: '接入',
  output: '输出',
  sensor: '感应',
  safety: '安全',
  commands: '指令',
}
const openFlowPanels = ref<FlowPanel[]>([])
const activeFlowPanel = ref<FlowPanel | null>(null)
const flowPanelPositionStyle = computed<CSSProperties>(() => ({
  '--flow-panel-sticky-top': `${flowPanelStickyTop.value}px`,
} as CSSProperties))
let flowDashboardResizeObserver: ResizeObserver | null = null
function syncFlowPanelStickyTop() {
  const height = flowDashboardRef.value?.getBoundingClientRect().height || 0
  if (height > 0) flowPanelStickyTop.value = Math.ceil(height) + 10
}
const welcomeReadyToEnter = computed(() => welcomeLegalRead.value && welcomeConsentAccepted.value)
const welcomeLegalRevealActive = computed(() => welcomeLegalOpen.value && readGateClock.value < welcomeLegalRevealDoneAt.value)
const welcomeLegalRemainingMs = computed(() => Math.max(0, welcomeLegalUnlockAt.value - readGateClock.value))
const welcomeLegalRemainingSeconds = computed(() => Math.ceil(welcomeLegalRemainingMs.value / 1000))
const welcomeLegalCountdownActive = computed(() => !welcomeLegalRevealActive.value && welcomeLegalRemainingMs.value > 0)
const welcomeLegalGateActive = computed(() => welcomeLegalRevealActive.value || welcomeLegalCountdownActive.value)
const welcomeLegalElapsedMs = computed(() => Math.max(0, readGateClock.value - welcomeLegalStartedAt.value))
const chatConsentRemainingMs = computed(() => Math.max(0, chatConsentUnlockAt.value - readGateClock.value))
const chatConsentRemainingSeconds = computed(() => Math.ceil(chatConsentRemainingMs.value / 1000))
const chatConsentCountdownActive = computed(() => chatConsentRemainingMs.value > 0)
function emitWelcomeCoverState() {
  try {
    window.dispatchEvent(new CustomEvent(SETUP_WELCOME_COVER_EVENT, { detail: { open: welcomeCoverOpen.value } }))
  } catch {}
}
function updateViewportLabel() {
  const width = Math.round(window.innerWidth)
  if (width < 560) viewportLabel.value = '小窗适配'
  else if (width < 960) viewportLabel.value = '中窗适配'
  else viewportLabel.value = '宽屏适配'
}
function startChatConsentGate(force = false) {
  if (chatConsentAccepted.value && !force) return
  chatConsentChecked.value = false
  readGateClock.value = Date.now()
  chatConsentUnlockAt.value = readGateClock.value + CHAT_CONSENT_MIN_READ_MS
}
function welcomeLegalLineStyle(line: { startMs: number }, idx: number) {
  return {
    '--ime-delay': `${Math.max(0, line.startMs - 90)}ms`,
    '--line-delay': `${idx >= WELCOME_LEGAL_HEADLINE_COUNT ? line.startMs : 0}ms`,
  }
}
function welcomeLegalCharStyle(char: WelcomeLegalTypedChar) {
  return {
    '--char-delay': `${char.charDelayMs}ms`,
    '--pinyin-delay': `${char.pinyinDelayMs}ms`,
    '--cursor-delay': `${char.cursorDelayMs}ms`,
    '--cursor-duration': `${Math.max(42, char.cursorDurationMs - 2)}ms`,
    '--pinyin-duration': `${Math.max(38, char.pinyinDuration)}ms`,
    '--pinyin-steps': String(Math.max(1, char.pinyin.length)),
    '--pinyin-frame-duration': `${Math.max(44, Math.min(char.cursorDurationMs + 10, char.pinyinDuration + WELCOME_LEGAL_CHAR_ANIMATION_MS))}ms`,
  }
}
function welcomeLegalCharVisible(char: WelcomeLegalTypedChar) {
  const startMs = char.pinyin ? char.pinyinDelayMs : char.charDelayMs
  return welcomeLegalElapsedMs.value >= startMs
}
function welcomeLegalCharCommitted(char: WelcomeLegalTypedChar) {
  return welcomeLegalElapsedMs.value >= char.charDelayMs
}
function welcomeLegalCharComposing(char: WelcomeLegalTypedChar) {
  return Boolean(char.pinyin) && welcomeLegalCharVisible(char) && !welcomeLegalCharCommitted(char)
}
function welcomeLegalVisiblePinyin(char: WelcomeLegalTypedChar) {
  if (!char.pinyin) return ''
  const elapsedMs = welcomeLegalElapsedMs.value - char.pinyinDelayMs
  if (elapsedMs < 0) return ''
  let visibleCount = 0
  for (let idx = 0; idx < char.pinyinLetters.length; idx += 1) {
    if (elapsedMs >= (char.pinyinLetterOffsets[idx] || 0)) visibleCount = idx + 1
  }
  return char.pinyinLetters.slice(0, visibleCount).join('')
}
function welcomeLegalPinyinLetterStyle(char: WelcomeLegalTypedChar, letterIdx: number) {
  return {
    '--letter-delay': `${char.pinyinDelayMs + (char.pinyinLetterOffsets[letterIdx] || 0)}ms`,
    '--letter-duration': `${Math.max(20, char.pinyinLetterDurations[letterIdx] || 12)}ms`,
  }
}
function openWelcomeLegal() {
  welcomeLegalSessionKey.value += 1
  welcomeLegalOpen.value = true
  welcomeLegalStartedAt.value = Date.now()
  readGateClock.value = welcomeLegalStartedAt.value
  welcomeLegalRevealDoneAt.value = readGateClock.value + WELCOME_LEGAL_REVEAL_MS
  welcomeLegalUnlockAt.value = welcomeLegalRevealDoneAt.value + WELCOME_LEGAL_MIN_READ_MS
}
function ackWelcomeLegal() {
  if (welcomeLegalRevealActive.value) {
    ElMessage.warning('请等安全声明完整呈现。')
    return
  }
  if (welcomeLegalCountdownActive.value) {
    ElMessage.warning(`请继续阅读 ${welcomeLegalRemainingSeconds.value} 秒。`)
    return
  }
  welcomeLegalRead.value = true
  welcomeLegalOpen.value = false
}
function enterWelcomeFlow() {
  if (!welcomeLegalRead.value) {
    openWelcomeLegal()
    ElMessage.warning('请先阅读完整安全声明。')
    return
  }
  if (!welcomeReadyToEnter.value) {
    ElMessage.warning('请先勾选知情同意。')
    return
  }
  welcomeCoverOpen.value = false
  startChatConsentGate()
  void nextTick(() => {
    scheduleLiquidGlassRebuild()
    const shell = setupPageRef.value
    if (shell) shell.scrollTop = 0
    window.scrollTo({ top: 0, left: 0, behavior: 'auto' })
    flowDashboardRef.value?.scrollIntoView({ behavior: 'auto', block: 'start' })
  })
}
function acceptChatConsent() {
  if (!chatConsentChecked.value) {
    ElMessage.warning('请先勾选对话使用声明。')
    return
  }
  if (chatConsentCountdownActive.value) {
    ElMessage.warning(`请继续阅读 ${chatConsentRemainingSeconds.value} 秒。`)
    return
  }
  chatConsentAccepted.value = true
  void nextTick(() => scheduleLiquidGlassRebuild())
}
function toggleFlowPanel(panel: FlowPanel) {
  const current = openFlowPanels.value
  if (!current.includes(panel)) {
    openFlowPanels.value = FLOW_PANEL_ORDER.filter((item) => [...current, panel].includes(item))
    activeFlowPanel.value = null
    return
  }
  closeFlowPanel(panel)
}
function isFlowPanelOpen(panel: FlowPanel) {
  return openFlowPanels.value.includes(panel)
}
function flowPanelLabel(panel: FlowPanel) {
  return FLOW_PANEL_LABELS[panel]
}
function flowPanelDockSummary(panel: FlowPanel) {
  if (panel === 'device') return cockpitDeviceCompactLabel.value
  if (panel === 'bridge') return bridgePanelSummary.value
  if (panel === 'output') return outputBatteryMeters.value.map((meter) => `${meter.label}${meter.percent}`).join(' · ')
  if (panel === 'sensor') return sensorBatteryMeters.value.map((meter) => `${meter.label}${meter.percent}`).join(' · ')
  if (panel === 'safety') return cockpitSafetyCompactSummary.value
  return commandPanelSummary.value
}
function focusFlowPanel(panel: FlowPanel) {
  if (openFlowPanels.value.includes(panel)) activeFlowPanel.value = panel
}
function closeFlowPanel(panel: FlowPanel) {
  const current = openFlowPanels.value
  const closedIndex = current.indexOf(panel)
  const remaining = current.filter((item) => item !== panel)
  openFlowPanels.value = remaining
  if (activeFlowPanel.value === panel || !remaining.includes(activeFlowPanel.value as FlowPanel)) {
    activeFlowPanel.value = remaining[Math.min(Math.max(closedIndex, 0), remaining.length - 1)] || null
  }
}
function openWelcomePanel(panel: FlowPanel) {
  const cameFromWelcome = welcomeCoverOpen.value
  if (welcomeCoverOpen.value && !welcomeLegalRead.value) {
    openWelcomeLegal()
    ElMessage.warning('请先阅读完整安全声明。')
    return
  }
  if (welcomeCoverOpen.value && !welcomeReadyToEnter.value) {
    ElMessage.warning('请先勾选知情同意。')
    return
  }
  welcomeCoverOpen.value = false
  if (cameFromWelcome || (!chatConsentAccepted.value && chatConsentUnlockAt.value === 0)) startChatConsentGate()
  if (panel === 'bridge' && !aiConfigReady.value) aiConfigExpanded.value = true
  const next = cameFromWelcome
    ? [panel]
    : (openFlowPanels.value.includes(panel) ? openFlowPanels.value : [...openFlowPanels.value, panel])
  openFlowPanels.value = FLOW_PANEL_ORDER.filter((item) => next.includes(item))
  activeFlowPanel.value = panel
  void nextTick(() => flowDashboardRef.value?.scrollIntoView({ behavior: 'smooth', block: 'start' }))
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

async function handleSillyTavernEntry() {
  if (!sillyTavernBridgeReady.value) {
    // 插件还没部署：这一步确实得先部署，展开面板让用户点「部署」按钮。
    if (!sillyTavernPluginInstalled.value) {
      openWelcomePanel('bridge')
      const message = '还需要先把设备插件装进酒馆。请点下方的「部署酒馆插件」，装好后我会自动帮你启动酒馆。'
      setNotice(message, 'warning')
      ElMessage.warning(message)
      return
    }
    // 插件已部署、只是酒馆没跑：直接替用户启动，不再让他自己去开。
    // 后端 /open 会读酒馆自己的 config.yaml 端口、判端口占用、
    // 启动后确认「是酒馆」且「插件已加载」，失败时按原因给出下一步。
    openWelcomePanel('bridge')
    setNotice('酒馆还没启动，正在帮你启动，第一次可能要等十几秒…', 'info')
    await openSillyTavern()
    return
  }
  void openSillyTavern()
}

async function refreshAll(silent = false, forceAiSync = false) {
  loading.value = true
  if (!silent) pageError.value = ''
  try {
    let request = summaryRequest
    if (!request) {
      request = fetchJson('/api/onboarding/summary')
      summaryRequest = request
      void request.then(
        () => { if (summaryRequest === request) summaryRequest = null },
        () => { if (summaryRequest === request) summaryRequest = null },
      )
    }
    summary.value = await request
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

async function refreshFromHeader() {
  if (headerRefreshing.value) return
  headerRefreshing.value = true
  try {
    await refreshAll(false, true)
  } finally {
    window.setTimeout(() => { headerRefreshing.value = false }, 260)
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
    ElMessage.warning('请先在「剧情模型」保存模型密钥后再发起对话')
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
  if (sensorSnapshotRequest) return sensorSnapshotRequest
  const request = (async () => {
    try {
      const r: any = await fetchJson('/api/sensors/snapshot')
      const devs = Array.isArray(r?.devices) ? r.devices : []
      if (devs.length === 0) { sensorSnapshot.value = null; return }
      // 优先取当前控制设备，再退到推荐设备，最后才取最近有更新的那台，避免多设备时串感应数据。
      const me = pickSnapshotDevice(devs)
      if (!me) { sensorSnapshot.value = null; return }
      sensorSnapshot.value = { sphincterPressure: Number(me.sphincterPressure) || 0, tiptoePressure: Number(me.tiptoePressure) || 0, lastUpdateAt: Number(me.lastUpdateAt) || 0 }
    } catch (_) { /* best-effort */ }
  })()
  sensorSnapshotRequest = request
  await request
  if (sensorSnapshotRequest === request) sensorSnapshotRequest = null
}

async function applySelectedSensorPreset() {
  const preset = selectedSensorPreset.value
  if (!preset) return
  await simulateSensor(preset.kind, preset.value)
}

async function simulateSensor(kind: 'sphincterPressure' | 'tiptoePressure' | 'both', value: number) {
  if (!activeDevice.value?.connected) { ElMessage.warning('当前控制的设备未在线'); return }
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
    ElMessage.success(activeDevice.value?.id ? '当前设备的体感信号已归零' : '体感信号已归零')
  } catch (e: any) {
    ElMessage.error(e?.message || '清空失败')
  } finally {
    sensorBusy.value = ''
  }
}

async function loadBasePlays(force = false) {
  if (basePlaysLoaded && !force) return
  if (basePlaysRequest) return basePlaysRequest

  const request = (async () => {
    try {
      const res: any = await fetchJson('/api/device-spirit/plays')
      const all = Array.isArray(res?.plays) ? res.plays : []
      basePlays.value = all.filter((p: any) => p && p.id && !String(p.id).startsWith('custom-'))
      if (!basePlays.value.some((play) => play.id === selectedPlayId.value)) {
        selectedPlayId.value = basePlays.value[0]?.id || ''
      }
      basePlaysLoaded = true
    } catch (e) {
      // 拉不到就保留空数组，不阻断主流程；下次刷新会重试。
    }
  })()
  basePlaysRequest = request
  await request
  if (basePlaysRequest === request) basePlaysRequest = null
}

// 玩法 chip 点击：开一个多阶段玩法会话（按本地游戏规则），小念一轮推一段，强度由 sensor 动态定。
// 不再「一发脉冲 + 一长段就结束」：真机强度交给小念按阶段 + sensor 调 set_output，分多轮推进。
async function triggerPlay(play: any) {
  if (!play || !play.id) return
  if (!aiConfigReady.value) {
    ElMessage.warning('请先在「剧情模型」保存模型密钥')
    return
  }
  if (!activeDevice.value?.connected) {
    ElMessage.warning('设备未在线，无法触发玩法')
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
      `本地玩法引擎已接管设备；你调用 set_output 时只表达这一拍剧情意图，最终由引擎按体感信号、安全上限和停止线落到设备。`,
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
    '别急，设备现在跟着本地引擎走，不靠嘴上空说。',
  ],
  'pressure-edging-v2': [
    '这一轮节奏更快，我只写当前这一拍。',
    '体感贴近边缘时会立刻空拍，回落后再重新推上来。',
    '你只要回我一句，下一拍就继续。',
  ],
  'pressure-lock': [
    '保持住。',
    '我会让强度按当前阶段一点点压上去，体感过线就停。',
    '别和引擎抢节奏，设备已经在照规则执行。',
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
    '这一拍已经落到设备。',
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
      chatMessages.value.push({ role: 'system', content: '落地：设备以 ' + fallbackV + '/255 推 ' + fallbackD + 'ms（链路 ' + fb2.transport + '）' })
    } else if (fb2 && fb2.error) {
      chatMessages.value.push({ role: 'system', content: '设备落地失败：' + (fb2.error.message || fb2.error.code || '未知') })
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
    ElMessage.warning('请先在「剧情模型」保存模型密钥后再发起对话')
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
    // The sticky dashboard keeps the live refraction. The detail tray uses the
    // matching composited CSS material so page scrolling does not drag a large canvas.
    const cockpitElements = [flowDashboardRef.value].filter(Boolean) as HTMLElement[]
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
  (result) => result?.transport === 'noop' ? '当前无设备在线，暂停已记为 noop。' : `停止指令已发出，链路：${formatDispatchTransport(result)}。`,
)

async function openSillyTavern() {
  busy.value = 'open-st'
  try {
    const res: any = await apiPost('/api/install/sillytavern/open', {})
    if (res?.reachable) {
      const message = res?.action === 'started'
        ? `酒馆已经启动好了，正在打开：${res.url}`
        : `酒馆已打开：${res.url}`
      setNotice(message, 'success')
      ElMessage.success(message)
      // 启动后桥接才刚上线，刷新一次让页面状态跟上，
      // 否则用户会看到「已启动」但其它区块仍显示待启动。
      if (res?.action === 'started') await refreshAll(true, false)
      return
    }
    // 后端已按原因给出可操作的 notice，直接用它，不再自己拼「请双击 Start 脚本」这种指令。
    const hint = res?.notice || '还没检测到酒馆在运行。'
    setNotice(hint, 'warning')
    ElMessage.warning(hint)
  } catch (e: any) {
    ElMessage.error(e?.message || '打开酒馆失败')
  } finally {
    busy.value = ''
  }
}

function normalizeSillyTavernProgress(value: any, fallback: SillyTavernInstallProgress = IDLE_SILLYTAVERN_PROGRESS): SillyTavernInstallProgress {
  const phase = String(value?.phase || fallback.phase) as SillyTavernInstallProgress['phase']
  const mode = String(value?.mode || fallback.mode)
  return {
    active: value?.active === true,
    recovering: value?.recovering === true || (value?.active === true && phase === 'failed'),
    taskId: String(value?.taskId || fallback.taskId || ''),
    mode: mode === 'managed' || mode === 'offline' ? mode : '',
    phase,
    percent: Math.max(0, Math.min(100, Math.round(Number(value?.percent ?? fallback.percent) || 0))),
    message: String(value?.message || fallback.message || '正在准备酒馆'),
    startedAt: String(value?.startedAt || fallback.startedAt || ''),
    finishedAt: String(value?.finishedAt || fallback.finishedAt || ''),
    expiresAt: String(value?.expiresAt || fallback.expiresAt || ''),
    code: String(value?.code || fallback.code || ''),
    restartRequired: value?.restartRequired === true,
    resultMessage: String(value?.resultMessage || fallback.resultMessage || ''),
  }
}

const SILLYTAVERN_PROGRESS_PHASE_ORDER: Record<SillyTavernInstallProgress['phase'], number> = {
  idle: 0,
  preflight: 1,
  acquisition: 2,
  verification: 3,
  dependencies: 4,
  plugin: 5,
  complete: 6,
  failed: 6,
}

function sillyTavernProgressIsRecovery(progress: SillyTavernInstallProgress) {
  return progress.active && (progress.recovering || progress.phase === 'failed')
}

function sillyTavernProgressIsTerminal(progress: SillyTavernInstallProgress) {
  return !progress.active && (progress.phase === 'complete' || progress.phase === 'failed')
}

function nextSillyTavernProgressAuthority() {
  return ++sillyTavernProgressAuthoritySequence
}

function commitSillyTavernProgressAuthority(authority = 0) {
  if (authority > sillyTavernProgressAppliedAuthority) sillyTavernProgressAppliedAuthority = authority
}

function sillyTavernActivityCheckResolved(
  current: SillyTavernInstallProgress,
  progress: SillyTavernInstallProgress,
) {
  return sillyTavernProgressIsRecovery(current)
    && current.code === 'INSTALL_ACTIVITY_UNCERTAIN'
    && progress.active
    && !sillyTavernProgressIsRecovery(progress)
}

function sillyTavernProgressIsStale(
  progress: SillyTavernInstallProgress,
  {
    allowTaskSwitch = false,
    allowOptimisticTaskCompletion = false,
    authority = 0,
  }: {
    allowTaskSwitch?: boolean
    allowOptimisticTaskCompletion?: boolean
    authority?: number
  } = {},
) {
  if (authority > 0 && authority < sillyTavernProgressAppliedAuthority) return true
  const current = sillyTavernInstallProgress.value
  if (
    !allowOptimisticTaskCompletion
    && current.active
    && !current.taskId
    && progress.taskId
    && sillyTavernProgressIsTerminal(progress)
  ) {
    return true
  }
  if (!progress.taskId || !current.taskId) return false
  if (progress.taskId === current.taskId) {
    if (sillyTavernProgressIsTerminal(current) && progress.active) return true
    if (
      sillyTavernProgressIsTerminal(current)
      && sillyTavernProgressIsTerminal(progress)
      && progress.phase !== current.phase
    ) return true
    if (
      sillyTavernProgressIsRecovery(current)
      && progress.phase !== 'failed'
      && !sillyTavernActivityCheckResolved(current, progress)
    ) return true
    return false
  }
  if (allowTaskSwitch) return false
  return current.active || sillyTavernProgressIsTerminal(current)
}

function reconcileSillyTavernProgress(progress: SillyTavernInstallProgress) {
  const current = sillyTavernInstallProgress.value
  if (!progress.taskId || progress.taskId !== current.taskId) return progress
  if (sillyTavernActivityCheckResolved(current, progress)) return progress

  const next = {
    ...progress,
    percent: Math.max(current.percent, progress.percent),
  }
  if (
    current.active
    && progress.active
    && (
      progress.percent < current.percent
      || SILLYTAVERN_PROGRESS_PHASE_ORDER[progress.phase] < SILLYTAVERN_PROGRESS_PHASE_ORDER[current.phase]
    )
  ) {
    next.phase = current.phase
    next.message = current.message
    next.code = current.code || next.code
    next.resultMessage = current.resultMessage || next.resultMessage
    next.recovering = current.recovering
  }
  return next
}

function sillyTavernProgressPollDelay(progress: SillyTavernInstallProgress = sillyTavernInstallProgress.value) {
  return sillyTavernProgressIsRecovery(progress) ? 2000 : 500
}

function stopSillyTavernProgressPolling() {
  sillyTavernProgressPolling = false
  sillyTavernProgressGeneration += 1
  if (sillyTavernProgressTimer !== null) {
    window.clearTimeout(sillyTavernProgressTimer)
    sillyTavernProgressTimer = null
  }
  sillyTavernProgressRequest?.controller.abort()
  sillyTavernProgressRequest = null
}

function disposeSillyTavernInstallLifecycle() {
  sillyTavernInstallLifecycleActive = false
  sillyTavernInstallLifecycleGeneration += 1
  sillyTavernInstallStatusGeneration += 1
  sillyTavernProvisionGeneration += 1
  commitSillyTavernProgressAuthority(nextSillyTavernProgressAuthority())
  sillyTavernInstallStatusRequest?.controller.abort()
  sillyTavernInstallStatusRequest = null
  sillyTavernProvisionRequest?.controller.abort()
  sillyTavernProvisionRequest = null
  stopSillyTavernProgressPolling()
}

function applySillyTavernProgressSnapshot(
  value: any,
  options: {
    allowTaskSwitch?: boolean
    allowOptimisticTaskCompletion?: boolean
    authority?: number
  } = {},
) {
  const explicitIdle = value?.active !== true && value?.phase === 'idle' && !value?.taskId
  let progress = normalizeSillyTavernProgress(
    value,
    explicitIdle ? IDLE_SILLYTAVERN_PROGRESS : sillyTavernInstallProgress.value,
  )
  if (sillyTavernProgressIsStale(progress, options)) return 'stale' as const
  progress = reconcileSillyTavernProgress(progress)
  commitSillyTavernProgressAuthority(options.authority)
  if (progress.mode === 'managed' || progress.mode === 'offline') sillyTavernInstallMode.value = progress.mode
  if (sillyTavernProgressIsRecovery(progress)) {
    sillyTavernInstallProgress.value = progress
    sillyTavernInstallFailureCode.value = progress.code || 'INSTALL_TIMEOUT'
    sillyTavernInstallError.value = progress.resultMessage || '安装超时，后台正在安全结束任务。'
    return 'recovering' as const
  }
  if (progress.active) {
    sillyTavernInstallProgress.value = progress
    return 'active' as const
  }

  if (progress.phase === 'complete') {
    sillyTavernInstallProgress.value = progress
    sillyTavernRestartRequired.value = progress.restartRequired
    sillyTavernInstallError.value = ''
    sillyTavernInstallFailureCode.value = ''
    return 'terminal' as const
  }
  if (progress.phase === 'failed') {
    sillyTavernInstallProgress.value = progress
    sillyTavernInstallFailureCode.value = progress.code || sillyTavernInstallFailureCode.value || 'SILLYTAVERN_PROVISION_FAILED'
    if (progress.resultMessage) sillyTavernInstallError.value = progress.resultMessage
    return 'terminal' as const
  }
  return 'idle' as const
}

function loadSillyTavernProgress(generation = sillyTavernProgressGeneration): Promise<void> {
  if (!sillyTavernInstallLifecycleActive || generation !== sillyTavernProgressGeneration) return Promise.resolve()
  if (sillyTavernProgressRequest?.generation === generation) return sillyTavernProgressRequest.promise

  const lifecycleGeneration = sillyTavernInstallLifecycleGeneration
  const authority = nextSillyTavernProgressAuthority()
  const controller = new AbortController()
  const request = {
    generation,
    authority,
    controller,
    promise: Promise.resolve(),
  }
  request.promise = (async () => {
    try {
      const response = await fetch('/api/install/sillytavern/progress', {
        cache: 'no-store',
        signal: controller.signal,
      })
      if (!response.ok) throw new Error(`HTTP ${response.status}`)
      const progress: any = await response.json()
      if (
        controller.signal.aborted
        || !sillyTavernInstallLifecycleActive
        || lifecycleGeneration !== sillyTavernInstallLifecycleGeneration
        || generation !== sillyTavernProgressGeneration
      ) return
      const state = applySillyTavernProgressSnapshot(progress, {
        allowTaskSwitch: true,
        authority,
      })
      if (state === 'terminal') {
        stopSillyTavernProgressPolling()
      } else if (state === 'idle' && busy.value !== 'install-plugin' && sillyTavernInstallProgress.value.active) {
        const activityCheckResolved = sillyTavernInstallProgress.value.code === 'INSTALL_ACTIVITY_UNCERTAIN'
        if (activityCheckResolved) {
          sillyTavernInstallError.value = ''
          sillyTavernInstallFailureCode.value = ''
        }
        sillyTavernInstallProgress.value = sillyTavernInstallError.value
          ? { ...sillyTavernInstallProgress.value, active: false }
          : { ...IDLE_SILLYTAVERN_PROGRESS }
        stopSillyTavernProgressPolling()
      }
    } catch (error: any) {
      if (error?.name !== 'AbortError') {
        // The long-running provision request remains authoritative when this optional snapshot is unavailable.
      }
    } finally {
      if (
        sillyTavernInstallLifecycleActive
        && lifecycleGeneration === sillyTavernInstallLifecycleGeneration
        && sillyTavernProgressRequest === request
      ) sillyTavernProgressRequest = null
    }
  })()
  sillyTavernProgressRequest = request
  return request.promise
}

async function runSillyTavernProgressPoll(generation: number) {
  await loadSillyTavernProgress(generation)
  if (
    !sillyTavernInstallLifecycleActive
    || !sillyTavernProgressPolling
    || generation !== sillyTavernProgressGeneration
  ) return
  sillyTavernProgressTimer = window.setTimeout(() => {
    sillyTavernProgressTimer = null
    void runSillyTavernProgressPoll(generation)
  }, sillyTavernProgressPollDelay())
}

function startSillyTavernProgressPolling() {
  if (!sillyTavernInstallLifecycleActive || sillyTavernProgressPolling) return
  sillyTavernProgressRequest?.controller.abort()
  sillyTavernProgressPolling = true
  const generation = ++sillyTavernProgressGeneration
  void runSillyTavernProgressPoll(generation)
}

async function loadSillyTavernInstallStatus() {
  if (!sillyTavernInstallLifecycleActive) return null
  const lifecycleGeneration = sillyTavernInstallLifecycleGeneration
  const authority = nextSillyTavernProgressAuthority()
  const generation = ++sillyTavernInstallStatusGeneration
  sillyTavernInstallStatusRequest?.controller.abort()
  const controller = new AbortController()
  const request = { generation, lifecycleGeneration, authority, controller }
  sillyTavernInstallStatusRequest = request
  try {
    const response = await fetch('/api/install/sillytavern/status', {
      cache: 'no-store',
      signal: controller.signal,
    })
    if (!response.ok) throw new Error(`HTTP ${response.status}`)
    const status: any = await response.json()
    if (
      controller.signal.aborted
      || !sillyTavernInstallLifecycleActive
      || lifecycleGeneration !== sillyTavernInstallLifecycleGeneration
      || generation !== sillyTavernInstallStatusGeneration
      || sillyTavernInstallStatusRequest !== request
    ) return null
    sillyTavernInstallStatus.value = status
    const progress = status?.acquisition?.managed?.progress
    if (progress) {
      const state = applySillyTavernProgressSnapshot(progress, {
        allowTaskSwitch: true,
        authority,
      })
      if (state === 'active' || state === 'recovering') startSillyTavernProgressPolling()
      else if (state === 'terminal') stopSillyTavernProgressPolling()
    }
    return status
  } catch (error: any) {
    if (error?.name === 'AbortError') return null
    return null
  } finally {
    if (
      sillyTavernInstallLifecycleActive
      && lifecycleGeneration === sillyTavernInstallLifecycleGeneration
      && sillyTavernInstallStatusRequest === request
    ) sillyTavernInstallStatusRequest = null
  }
}

function compactSillyTavernInstallError(result: any, responseStatus = 0) {
  const message = result?.message || result?.error?.message || result?.error || (responseStatus ? `HTTP ${responseStatus}` : '酒馆部署失败')
  const lines = [message, result?.stderr, result?.stdout]
    .filter(Boolean)
    .flatMap((value) => String(value).split(/\r?\n/))
    .map((line) => line.trim())
    .filter(Boolean)
  return [...new Set(lines)].slice(-12).join('\n').slice(-4000) || '酒馆部署失败'
}

async function provisionSillyTavern(mode: SillyTavernInstallMode) {
  if (
    !sillyTavernInstallLifecycleActive
    || sillyTavernInstallRunning.value
    || (busy.value && busy.value !== 'install-plugin')
  ) return
  if (mode === 'offline' && !sillyTavernOfflineAvailable.value) {
    sillyTavernInstallMode.value = mode
    sillyTavernInstallFailureCode.value = 'OFFLINE_BUNDLE_UNAVAILABLE'
    sillyTavernInstallError.value = '当前版本未附带完整离线包。'
    sillyTavernInstallProgress.value = {
      ...IDLE_SILLYTAVERN_PROGRESS,
      active: false,
      mode,
      phase: 'failed',
      percent: 0,
      message: '离线安装不可用',
      code: 'OFFLINE_BUNDLE_UNAVAILABLE',
      resultMessage: sillyTavernInstallError.value,
    }
    ElMessage.warning(sillyTavernInstallRecoveryHint.value)
    return
  }

  const lifecycleGeneration = sillyTavernInstallLifecycleGeneration
  const generation = ++sillyTavernProvisionGeneration
  const authority = nextSillyTavernProgressAuthority()
  const controller = new AbortController()
  const request = { generation, lifecycleGeneration, authority, controller }
  const requestIsCurrent = () => (
    sillyTavernInstallLifecycleActive
    && lifecycleGeneration === sillyTavernInstallLifecycleGeneration
    && generation === sillyTavernProvisionGeneration
    && sillyTavernProvisionRequest === request
    && !controller.signal.aborted
  )
  sillyTavernProvisionRequest?.controller.abort()
  sillyTavernProvisionRequest = request
  busy.value = 'install-plugin'
  sillyTavernInstallStatusGeneration += 1
  sillyTavernInstallStatusRequest?.controller.abort()
  sillyTavernInstallStatusRequest = null
  sillyTavernInstallMode.value = mode
  sillyTavernInstallError.value = ''
  sillyTavernInstallFailureCode.value = ''
  sillyTavernRestartRequired.value = false
  notice.value = { text: '', type: 'info' }
  pageError.value = ''
  sillyTavernInstallProgress.value = {
    ...IDLE_SILLYTAVERN_PROGRESS,
    active: true,
    mode,
    phase: 'preflight',
    percent: 4,
    message: mode === 'offline' ? '正在核对离线安装包' : '正在检查本机环境',
    startedAt: new Date().toISOString(),
  }
  commitSillyTavernProgressAuthority(authority)
  startSillyTavernProgressPolling()

  try {
    const response = await fetch('/api/install/sillytavern/provision', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ mode, profileKey: selectedMachineProfile.value || undefined }),
      signal: controller.signal,
    })
    const result: any = await response.json().catch(() => null)
    if (!requestIsCurrent() || authority < sillyTavernProgressAppliedAuthority) return
    if (!response.ok || !result?.ok) {
      if (result?.progress?.active === true) {
        const recovery = result.progress.phase === 'failed'
        if (!recovery) {
          sillyTavernInstallFailureCode.value = ''
          sillyTavernInstallError.value = ''
        }
        const state = applySillyTavernProgressSnapshot(result.progress, { allowTaskSwitch: true, authority })
        if (state === 'stale') return
        const message = String(result?.error?.message || '已有安装任务正在运行，请等待完成。')
        setNotice(recovery ? sillyTavernInstallRecoveryHint.value : message, recovery ? 'error' : 'info')
        if (recovery) ElMessage.warning(sillyTavernInstallRecoveryHint.value)
        else ElMessage.info(message)
        return
      }
      sillyTavernInstallFailureCode.value = String(result?.code || result?.error?.code || 'SILLYTAVERN_PROVISION_FAILED')
      sillyTavernInstallError.value = compactSillyTavernInstallError(result, response.status)
      const failed = normalizeSillyTavernProgress(result?.progress, sillyTavernInstallProgress.value)
      const failedProgress: SillyTavernInstallProgress = {
        ...failed,
        active: result?.progress?.active === true,
        recovering: result?.progress?.active === true,
        phase: 'failed',
        message: '部署未完成',
        code: sillyTavernInstallFailureCode.value,
        resultMessage: sillyTavernInstallError.value,
      }
      if (sillyTavernProgressIsStale(failedProgress, {
        allowTaskSwitch: true,
        allowOptimisticTaskCompletion: true,
        authority,
      })) return
      commitSillyTavernProgressAuthority(authority)
      sillyTavernInstallProgress.value = failedProgress
      setNotice(sillyTavernInstallRecoveryHint.value, 'error')
      ElMessage.error(result?.message || result?.error?.message || '酒馆部署未完成')
      return
    }

    const completed = normalizeSillyTavernProgress(result?.progress, sillyTavernInstallProgress.value)
    const completedProgress: SillyTavernInstallProgress = {
      ...completed,
      active: false,
      phase: 'complete',
      percent: 100,
      message: sillyTavernRestartRequired.value ? '部署完成，等待酒馆重启' : '部署完成',
    }
    if (sillyTavernProgressIsStale(completedProgress, {
      allowTaskSwitch: true,
      allowOptimisticTaskCompletion: true,
      authority,
    })) return
    commitSillyTavernProgressAuthority(authority)
    sillyTavernRestartRequired.value = result?.restartRequired === true
    completedProgress.restartRequired = sillyTavernRestartRequired.value
    completedProgress.message = sillyTavernRestartRequired.value ? '部署完成，等待酒馆重启' : '部署完成'
    sillyTavernInstallProgress.value = completedProgress
    const successMessage = String(result?.message || '酒馆与桥接插件已准备完成。')
    setNotice(successMessage, 'success')
    ElMessage.success(successMessage)
    await Promise.all([loadSillyTavernInstallStatus(), refreshAll(true)])
    if (!requestIsCurrent()) return
    if (sillyTavernBridgeReady.value) sillyTavernRestartRequired.value = false
  } catch (e: any) {
    if (!requestIsCurrent() || e?.name === 'AbortError') return
    sillyTavernInstallFailureCode.value = 'INSTALL_REQUEST_FAILED'
    sillyTavernInstallError.value = String(e?.message || '无法连接本机安装服务')
    sillyTavernInstallProgress.value = {
      ...sillyTavernInstallProgress.value,
      phase: 'failed',
      message: '部署未完成',
    }
    setNotice(sillyTavernInstallRecoveryHint.value, 'error')
    ElMessage.error(sillyTavernInstallError.value)
  } finally {
    if (requestIsCurrent()) {
      sillyTavernProvisionRequest = null
      busy.value = ''
      if (sillyTavernInstallProgress.value.active) startSillyTavernProgressPolling()
      else stopSillyTavernProgressPolling()
    }
  }
}

async function runSillyTavernPrimaryAction() {
  if (sillyTavernPluginInstalled.value || sillyTavernBridgeReady.value || sillyTavernRestartRequired.value) {
    if (sillyTavernRestartRequired.value) ElMessage.warning('请先重启现有酒馆，让本次更新生效。')
    await openSillyTavern()
    return
  }
  await provisionSillyTavern('managed')
}

function openSillyTavernOfficialGuide() {
  const opened = window.open(sillyTavernOfficialGuideUrl.value, '_blank', 'noopener,noreferrer')
  if (opened) opened.opener = null
}

async function copySillyTavernInstallCommand() {
  const script = String(sillyTavernInstallStatus.value?.installScript?.path || 'scripts/install-plugin.js')
  const target = String(sillyTavernInstallStatus.value?.acquisition?.managed?.targetDir || '').trim()
  const existingInstall = sillyTavernInstallStatus.value?.installDirValid === true
  const targetFlag = existingInstall ? '--sillytavern-dir' : '--install-sillytavern-dir'
  const command = [
    'node',
    JSON.stringify(script),
    ...(target ? [targetFlag, JSON.stringify(target)] : []),
    ...(existingInstall ? ['--no-start-sillytavern'] : []),
    '--skip-control-panel',
    '--sillytavern-port',
    '8001',
    '--no-tty',
  ].join(' ')
  try {
    await navigator.clipboard.writeText(command)
    ElMessage.success('安装命令已复制')
  } catch (_) {
    ElMessage.info(command)
  }
}

async function saveAiConfig() {
  busy.value = 'save-ai'
  notice.value = { text: '', type: 'info' }
  pageError.value = ''
  try {
    const result = await apiPost('/api/onboarding/ai-config/save', {
      provider: aiForm.provider,
      model: aiForm.model,
      apiKey: aiForm.apiKey,
      baseUrl: aiForm.baseUrl,
    })
    const message = result?.source === 'local'
      ? '剧情模型已保存在本机；酒馆启动后可继续同步。'
      : '剧情模型已同步到控制端与酒馆。'
    setNotice(message, 'success')
    ElMessage.success(message)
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
  const nextTheme: ThemeMode = effectiveTheme.value === 'dark' ? 'light' : 'dark'
  if (themeTransitionApplyTimer) window.clearTimeout(themeTransitionApplyTimer)
  if (themeTransitionDoneTimer) window.clearTimeout(themeTransitionDoneTimer)
  themeTransitionTarget.value = nextTheme
  themeTransitionKey.value += 1
  themeTransitionActive.value = true
  const reducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches
  themeTransitionApplyTimer = window.setTimeout(() => {
    themePreference.value = nextTheme
    try { localStorage.setItem(THEME_PREF_KEY, nextTheme) } catch (_) {}
    syncExternalTheme()
  }, reducedMotion ? 0 : 180)
  themeTransitionDoneTimer = window.setTimeout(() => {
    themeTransitionActive.value = false
    themeTransitionApplyTimer = null
    themeTransitionDoneTimer = null
  }, reducedMotion ? 80 : 720)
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
type PendingSensorFrame = {
  deviceId: string
  sp?: number
  tt?: number
  source: string
  at: number
}
let pendingSensorFrame: PendingSensorFrame | null = null
let sensorRenderFrame: number | null = null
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
  return autoPilotEnabled.value ? '目标待绑定' : '当前设备'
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
  if (autoPilotBusy.value && !autoPilotEnabled.value) return proactiveCompanionEnabled.value ? '主动回合运行中' : '自动闭环切换中'
  if (autoPilotYieldingToPlay.value) return '自动闭环 · 已让位'
  if (autoPilotEnabled.value && !String(autoPilotDeviceId.value || '').trim()) return '自动闭环 · 目标待绑定'
  if (autoPilotEnabled.value) return `自动闭环 · ${autoPilotDeviceName.value}`
  if (proactiveCompanionEnabled.value) return `主动回合 · ${autoPilotDeviceName.value}`
  if (autoPilotDeviceId.value) return `上次闭环 · ${autoPilotDeviceName.value}`
  return '自动闭环待机'
})
const autoPilotStatusHint = computed(() => {
  if (autoPilotYieldingToPlay.value) {
    const playTitle = runtimeAutoPilotStatus.value.yieldPlayTitle || runtimePlayStatus.value.title || '本地玩法'
    return `${playTitle} 正在按本地引擎控制设备；自动闭环暂时让位，停止玩法后会继续等待体感信号。`
  }
  if (runtimeAutoPilotStatus.value.proactiveEnabled && !autoPilotEnabled.value) {
    const seconds = Math.ceil(Math.max(0, Number(runtimeAutoPilotStatus.value.nextProactiveAt) - liveClock.value) / 1000)
    return `${autoPilotDeviceName.value} · 后端随机主动回合已开启${seconds > 0 ? `，约 ${seconds}s 后下一次` : ''}`
  }
  if (autoPilotEnabled.value) {
    if (!String(autoPilotDeviceId.value || '').trim()) return '自动闭环已开启，但后端状态缺少 deviceId；新后端会在读取状态或下一次触发前自动补绑第一台在线设备。'
    const triggerSummary = autoPilotFireCount.value > 0 ? `已触发 ${autoPilotFireCount.value} 次` : '等待下一次有效体感信号'
    return `${autoPilotDeviceName.value} · ${triggerSummary}`
  }
  if (autoPilotDeviceId.value) return `上次绑定 ${autoPilotDeviceName.value}`
  return '开启后会锁定当前控制设备'
})
const autoPilotSenseLabel = computed(() => {
  if (autoPilotBusy.value) return '小念锁定中'
  if (autoPilotYieldingToPlay.value) return '玩法接管中'
  if (runtimeAutoPilotStatus.value.proactiveEnabled && !autoPilotEnabled.value) return `主动 ${runtimeAutoPilotStatus.value.proactiveFireCount} 次`
  if (autoPilotEnabled.value) {
    const count = autoPilotFireCount.value
    return count > 0 ? `已喂给小念 ${count} 次` : '体感喂给小念'
  }
  if (sensorAlive.value) return '体感在线'
  return '等待体感'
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
    ? '小念正按体感信号自动推进剧情 + 控制设备，再点关闭'
    : '开启后：体感变化由小念自动读取并推进剧情、控制设备'
})
const proactiveCompanionReady = computed(() => aiConfigReady.value && chatConsentAccepted.value && !!activeDevice.value?.connected)
const proactiveCompanionRemainingMs = computed(() => Math.max(0, proactiveCompanionNextAt.value - liveClock.value))
const proactiveCompanionTone = computed<ControlChipState>(() => {
  if (proactiveCompanionBusy.value) return 'info'
  if (proactiveCompanionEnabled.value && autoPilotBusy.value) return 'info'
  if (proactiveCompanionEnabled.value && proactiveCompanionReady.value) return 'on'
  if (proactiveCompanionEnabled.value) return 'warn'
  return proactiveCompanionReady.value ? 'info' : 'off'
})
const proactiveCompanionButtonText = computed(() => {
  if (proactiveCompanionBusy.value) return '靠近中'
  return proactiveCompanionEnabled.value ? '主动开' : '主动'
})
const proactiveCompanionStatusText = computed(() => {
  if (!proactiveCompanionReady.value) return '待模型/设备'
  if (proactiveCompanionBusy.value) return '切换中'
  if (proactiveCompanionEnabled.value && autoPilotBusy.value) return '主动生成中'
  if (!proactiveCompanionEnabled.value) return '随机主动关闭'
  const seconds = Math.ceil(proactiveCompanionRemainingMs.value / 1000)
  return seconds > 0 ? `约 ${seconds}s 后主动` : '后端排程中'
})
const proactiveCompanionTitle = computed(() => {
  if (!aiConfigReady.value) return '请先保存剧情模型'
  if (!chatConsentAccepted.value) return '请先确认小念对话免责声明'
  if (!activeDevice.value?.connected) return '请先接入在线设备'
  if (proactiveCompanionBusy.value) return '正在切换小念主动回合'
  if (proactiveCompanionEnabled.value) return `后端随机主动回合已开启，已触发 ${proactiveCompanionFireCount.value} 次；再点关闭`
  return '开启后由后端随机间隔主动开口，并可按安全链路控制设备'
})

async function toggleProactiveCompanion() {
  if (proactiveCompanionBusy.value) return
  const next = !proactiveCompanionEnabled.value
  if (next && !proactiveCompanionReady.value) {
    ElMessage.warning(proactiveCompanionTitle.value)
    return
  }
  proactiveCompanionBusy.value = true
  try {
    const res = await fetch('/api/autopilot/proactive', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ enabled: next, deviceId: activeDevice.value?.id || autoPilotDeviceId.value || '' }),
    })
    const data = await res.json()
    if (!res.ok) throw new Error(data?.error?.message || data?.message || `HTTP ${res.status}`)
    applyAutoPilotRuntimeStatus(data)
    syncAutoPilotStreamState()
    if (next) ElMessage.success('小念主动回合已交给后端；玩法运行或正在回复时会自动顺延。')
    else ElMessage.info('小念随机主动回合已关闭')
  } catch (e: any) {
    ElMessage.error(e?.message || '主动回合切换失败')
  } finally {
    proactiveCompanionBusy.value = false
  }
}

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
  return Number.isInteger(n) ? String(n) : n.toFixed(2)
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
  return pct === null ? '--' : `${pct.toFixed(2)}%`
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
    scale: Number((pct / 100).toFixed(5)),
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
function outputBatteryMeter(id: 'strength' | 'shock', label: string, value: number, ceiling: number, route: string, tone: string) {
  const safeCeiling = Math.max(1, Number(ceiling) || 255)
  const safeValue = Math.max(0, Math.min(safeCeiling, Number(value) || 0))
  const pct = Number(((safeValue / safeCeiling) * 100).toFixed(2))
  return {
    id,
    label,
    pct,
    fill: `${pct.toFixed(2)}%`,
    scale: Number((pct / 100).toFixed(5)),
    percent: `${Math.round(pct)}%`,
    raw: `${Math.round(safeValue)}/${Math.round(safeCeiling)}`,
    route,
    tone,
  }
}
const outputBatteryMeters = computed(() => [
  outputBatteryMeter('strength', '震动', liveStrength.value, liveStrength.ceiling, liveStrengthRouteLabel.value, liveStrengthTone.value),
  outputBatteryMeter('shock', '电击', liveShock.value, liveShock.ceiling, liveShockRouteLabel.value, liveShockTone.value),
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
const sensorSourceLabel = computed(() => liveSource.value === 'device' ? '设备回传' : liveSource.value === 'simulator' ? '仿真注入' : '待机')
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
  if (!target) return activeDevice.value?.id ? '感应同步中' : '接入设备后同步'
  if (target <= 250) return '毫秒级感应同步'
  if (target <= 1000) return '实时感应同步'
  return '稳定感应同步'
})
const sensorLiveTone = computed(() => toneOf(liveDisplay.sp, maxScaleSp.value) === 'danger' || toneOf(liveDisplay.tt, maxScaleTt.value) === 'danger' ? 'danger' : sensorAlive.value ? 'ok' : 'idle')
function resetSensorPanel() {
  cancelSensorRenderFrame()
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

function applySensorValues(sp: number | null, tt: number | null, source: string, at: number, updated: 'sp' | 'tt' | 'both' = 'both') {
  if (typeof sp === 'number') {
    liveDisplay.sp = sp
    if (updated === 'sp' || updated === 'both') {
      if (spHistory.value.length >= 40) spHistory.value.shift()
      spHistory.value.push(sp)
    }
  }
  if (typeof tt === 'number') {
    liveDisplay.tt = tt
    if (updated === 'tt' || updated === 'both') {
      if (ttHistory.value.length >= 40) ttHistory.value.shift()
      ttHistory.value.push(tt)
    }
  }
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
  const value = Number(r.displayValue ?? r.value)
  if (!Number.isFinite(value)) return
  const deviceId = String(r.deviceId)
  const at = Number(r.receivedAt) || Number(r.at) || Date.now()
  if (!pendingSensorFrame || pendingSensorFrame.deviceId !== deviceId) {
    pendingSensorFrame = { deviceId, source: String(r.source || ''), at }
  }
  pendingSensorFrame[idx] = value
  pendingSensorFrame.source = String(r.source || pendingSensorFrame.source || '')
  pendingSensorFrame.at = Math.max(pendingSensorFrame.at, at)
  if (sensorRenderFrame !== null) return
  sensorRenderFrame = window.requestAnimationFrame(flushSensorRenderFrame)
}
function flushSensorRenderFrame() {
  sensorRenderFrame = null
  const frame = pendingSensorFrame
  pendingSensorFrame = null
  if (!frame) return
  if (activeDevice.value && frame.deviceId !== activeDevice.value.id) return
  const hasSp = typeof frame.sp === 'number'
  const hasTt = typeof frame.tt === 'number'
  if (!hasSp && !hasTt) return
  const updated = hasSp && hasTt ? 'both' : hasSp ? 'sp' : 'tt'
  applySensorValues(
    hasSp ? frame.sp! : liveDisplay.sp,
    hasTt ? frame.tt! : liveDisplay.tt,
    frame.source,
    frame.at,
    updated,
  )
}
function cancelSensorRenderFrame() {
  if (sensorRenderFrame !== null) {
    window.cancelAnimationFrame(sensorRenderFrame)
    sensorRenderFrame = null
  }
  pendingSensorFrame = null
}
function openSensorStream() {
  if (!pageIsVisible()) return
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
  cancelSensorRenderFrame()
  sensorStreamDeviceId = ''
  sensorReportDelayMs.value = null
}

function applyAutoPilotRuntimeStatus(status: any) {
  const sensorEnabled = !!status?.enabled
  const proactiveEnabled = !!status?.proactiveEnabled
  autoPilotEnabled.value = sensorEnabled
  proactiveCompanionEnabled.value = proactiveEnabled
  autoPilotFireCount.value = Number(status?.fireCount) || 0
  proactiveCompanionFireCount.value = Number(status?.proactiveFireCount) || 0
  proactiveCompanionNextAt.value = proactiveEnabled ? Number(status?.nextProactiveAt) || 0 : 0
  autoPilotDeviceId.value = (sensorEnabled || proactiveEnabled) ? String(status?.deviceId || activeDevice.value?.id || '').trim() : ''
  autoPilotBusy.value = !!status?.busy
  if ((sensorEnabled || proactiveEnabled) && autoPilotDeviceId.value) {
    syncActiveDeviceFromRuntime(autoPilotDeviceId.value, 'autopilot-status')
  }
}

async function toggleAutoPilot() { await setAutoPilot(!autoPilotEnabled.value) }
async function setAutoPilot(en: boolean) {
  if (en && !aiConfigReady.value) { ElMessage.warning('请先在「剧情模型」保存模型密钥后再开启自动闭环'); return }
  if (en && !activeDevice.value?.connected) { ElMessage.warning('当前控制的设备未在线，自动闭环需要一个在线设备'); return }
  autoPilotBusy.value = true
  try {
    const r: any = await apiPost('/api/autopilot/toggle', { enabled: en, deviceId: activeDevice.value?.id || '' })
    applyAutoPilotRuntimeStatus(r)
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
  if (!activeDevice.value) return '无设备'
  const label = String(activeDevice.value?.name || activeDevice.value?.nickname || activeDevice.value?.id || '设备').trim()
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
  if (source.kind === 'autopilot') {
    if (runtimeAutoPilotStatus.value.busy) return '小念正在锁定'
    return runtimeAutoPilotStatus.value.proactiveEnabled && !runtimeAutoPilotStatus.value.enabled ? '小念主动待命' : '小念体感闭环'
  }
  if (source.kind === 'bridge') return '酒馆桥接占用'
  if (source.kind === 'external' || source.kind === 'panel') return '外部控制活跃'
  if (!activeDevice.value?.connected) return '等待设备'
  return '小念自主导演'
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
      : (runtimeAutoPilotStatus.value.proactiveEnabled && !runtimeAutoPilotStatus.value.enabled
        ? `主动回合 · ${runtimeAutoPilotStatus.value.proactiveFireCount} 次`
        : `体感闭环 · ${runtimeAutoPilotStatus.value.fireCount} 次`)
  }
  if (source.kind === 'bridge') return '酒馆剧情承接中'
  if (source.kind === 'external' || source.kind === 'panel') return `${source.ownerText} 控制中`
  if (!activeDevice.value?.connected) return '接入设备后启用'
  return aiConfigReady.value ? '小念自由控档 · 玩法接管' : '先保存剧情模型'
})
const cockpitDeviceTone = computed(() => activeDevice.value?.connected ? (activeDeviceBattery.value !== null && activeDeviceBattery.value <= 20 ? 'warn' : 'ok') : 'idle')
const cockpitDeviceLabel = computed(() => String(activeDevice.value?.name || activeDevice.value?.nickname || activeDevice.value?.id || '未接入设备'))
const cockpitDeviceMeta = computed(() => {
  if (!activeDevice.value) return '没有可控设备'
  const transport = String(activeDevice.value?.data?.transport || activeDevice.value?.transport || 'mqtt').toUpperCase()
  const battery = activeDeviceBattery.value === null ? '' : ` · ${activeDeviceBattery.value}%`
  return activeDevice.value.connected ? `${transport}${battery}` : `离线 · ${transport}`
})
const cockpitDeviceCompactLabel = computed(() => {
  if (!activeDevice.value) return '无设备'
  if (!activeDevice.value.connected) return `${activeDeviceShortLabel.value} · 离线`
  return `${activeDeviceShortLabel.value} · ${activeDeviceTransportLabel.value} · ${activeDeviceBatteryLabel.value}`
})
const cockpitDeviceMicroLabel = computed(() => {
  if (!activeDevice.value) return '设备待接入'
  if (!activeDevice.value.connected) return `${activeDeviceShortLabel.value} · 离线`
  return `${activeDeviceShortLabel.value.replace(/^设备-/, '')} · ${activeDeviceBatteryLabel.value}`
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
const cockpitSensorMeta = computed(() => sensorAlive.value ? `${sensorSourceLabel.value} · ${sensorLiveAgeLabel.value}` : '设备感应或预设触发后更新')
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
  || '当前设备',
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
  ? '设备正按这一拍的意图持续保持，直到下次剧情指令或寸止打断。'
  : `设备正按这一拍的意图保持 ${(engineParams.holdMs / 1000).toFixed(1)}s，窗口结束后会自动交回传感器节奏。`)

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
  if (!pageIsVisible()) return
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
  if (!pageIsVisible()) return
  closeAutoPilotStream()
  try {
    autoPilotEventSource = new EventSource('/api/autopilot/stream')
    autoPilotEventSource.addEventListener('status', (e: MessageEvent) => { try { applyAutoPilotRuntimeStatus(JSON.parse(e.data)) } catch (_) {} })
    autoPilotEventSource.addEventListener('output', (e: MessageEvent) => { try { void onAutoOutput(JSON.parse(e.data)) } catch (_) {} })
    autoPilotEventSource.addEventListener('fail', (e: MessageEvent) => { try { const d = JSON.parse(e.data); ElMessage.warning(`自动闭环出错：${d?.message || ''}`) } catch (_) {} })
  } catch (_) { /* best-effort */ }
}
function closeAutoPilotStream() { if (autoPilotEventSource) { try { autoPilotEventSource.close() } catch (_) {}; autoPilotEventSource = null } }
function syncAutoPilotStreamState() {
  if (!pageIsVisible()) {
    closeAutoPilotStream()
    return
  }
  if (autoPilotEnabled.value || proactiveCompanionEnabled.value) {
    if (!autoPilotEventSource) openAutoPilotStream()
    return
  }
  closeAutoPilotStream()
}
function applyRuntimeSummary() {
  const autoPilot = summaryAutoPilot.value
  if (autoPilot) {
    applyAutoPilotRuntimeStatus(autoPilot)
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
  const trigger = String(d.trigger || '').trim()
  const label = trigger === 'proactive' ? '【主动·小念】' : '【自动·按体感】'
  if (reply) { chatMessages.value.push({ role: 'assistant', content: label + reply }); chatScrollBottom() }
  if (Array.isArray(d.commands) && d.commands.length > 0) {
    const okCount = d.commands.filter((cmd: any) => cmd?.result?.ok !== false).length
    const failCount = d.commands.length - okCount
    await loadDeviceCommands(String(autoPilotDeviceId.value || activeDevice.value?.id || '').trim())
    if (okCount > 0 && failCount === 0) {
      ElMessage.success(trigger === 'proactive' ? `小念主动推进并下发 ${okCount} 条指令` : `小念按体感信号自动推进剧情并下发 ${okCount} 条指令`)
    } else if (okCount > 0) {
      ElMessage.warning(`小念推进了剧情：${okCount} 条已下发，${failCount} 条未落地`)
    } else {
      ElMessage.warning('小念推进了剧情，但本轮设备指令未实际落地')
    }
  } else if (reply) {
    ElMessage.info(trigger === 'proactive' ? '小念主动开口推进了一段剧情' : '小念按体感信号推进了一段剧情')
  }
}

function pageIsVisible() {
  return document.visibilityState !== 'hidden'
}

function stopPagePolling() {
  if (timer) { window.clearInterval(timer); timer = null }
  if (sensorPollTimer) { window.clearInterval(sensorPollTimer); sensorPollTimer = null }
}

function startPagePolling() {
  if (!pageIsVisible()) return
  if (!timer) {
    timer = window.setInterval(() => {
      if (!pageIsVisible()) return
      void refreshAll(true)
      void loadDeviceCommands()
    }, SUMMARY_POLL_INTERVAL_MS)
  }
  if (!sensorPollTimer) {
    sensorPollTimer = window.setInterval(() => {
      if (pageIsVisible()) void loadSensorSnapshot()
    }, SENSOR_FALLBACK_POLL_INTERVAL_MS)
  }
}

function handlePageVisibilityChange() {
  if (!pageIsVisible()) {
    stopPagePolling()
    closeSensorStream()
    closePlayStream()
    closeAutoPilotStream()
    return
  }

  startPagePolling()
  openSensorStream()
  openPlayStream()
  syncAutoPilotStreamState()
  void refreshAll(true)
  void loadDeviceCommands()
  void loadSensorSnapshot()
}

onMounted(async () => {
  sillyTavernInstallLifecycleActive = true
  window.addEventListener(ACTIVE_DEVICE_SYNC_EVENT, handleExternalActiveDevice as EventListener)
  window.addEventListener('resize', updateViewportLabel)
  document.addEventListener('visibilitychange', handlePageVisibilityChange)
  updateViewportLabel()
  syncExternalTheme(false)
  themeObserver = new MutationObserver(() => syncExternalTheme())
  const observerOptions = { attributes: true, attributeFilter: [...EXTERNAL_THEME_ATTRIBUTES, 'class', 'style'] }
  themeObserver.observe(document.documentElement, observerOptions)
  themeObserver.observe(document.body, observerOptions)
  systemThemeMedia.addEventListener('change', handleSystemThemeChange)
  void loadSillyTavernInstallStatus()
  await refreshAll(false, true)
  await loadDeviceCommands()
  await initializeLiquidGlass()
  if (aiConfigReady.value) await chatLoadHistory()
  if (route.query.step === 'provision') await openProvision()
  await loadSensorSnapshot()
  startPagePolling()
  if (pageIsVisible()) {
    openSensorStream()
    openPlayStream()
  }
  void fetchPlayConfig()
  void loadSensorScale()
  void loadCeiling()
  readGateTimer = window.setInterval(() => { readGateClock.value = Date.now() }, WELCOME_LEGAL_CLOCK_MS)
  liveClockTimer = window.setInterval(() => { liveClock.value = Date.now() }, 250)
  if (pageIsVisible()) syncAutoPilotStreamState()
})

watch([devices, recommendedDevice], () => {
  syncActiveDeviceSelection()
}, { immediate: true })

watch(controlSourceSignature, (next, prev) => {
  if (!prev || !next || next === prev) return
  const source = effectiveControlSource.value
  if (source.kind === 'play') {
    setNotice(`当前设备已切到「${source.ownerText}」玩法控制。`, 'info')
    return
  }
  if (source.kind === 'autopilot') {
    setNotice(`自动闭环正在控制 ${source.deviceLabel || '当前设备'}。`, 'info')
    return
  }
  if (source.kind === 'bridge' || source.kind === 'external') {
    setNotice(`${source.ownerText} 正在控制 ${source.deviceLabel || '当前设备'}，当前页面已按运行态对齐。`, 'warning')
  }
})

watch(flowDashboardRef, (element) => {
  flowDashboardResizeObserver?.disconnect()
  flowDashboardResizeObserver = null
  if (!element) return
  syncFlowPanelStickyTop()
  if (typeof ResizeObserver === 'undefined') return
  flowDashboardResizeObserver = new ResizeObserver(syncFlowPanelStickyTop)
  flowDashboardResizeObserver.observe(element)
})

watch(welcomeCoverOpen, () => {
  emitWelcomeCoverState()
}, { immediate: true })

watch(activeFlowPanel, (panel) => {
  if (panel === 'bridge') {
    void loadSillyTavernInstallStatus()
    void loadMachineProfiles()
  }
})

// 机型档位是静态的机器信息，与安装生命周期无关，挂载时就取一次。
// 只依赖上面的 watch 不够：面板初始就可能已是 bridge，此时 watch 不会触发，
// 下拉会停在空值。
onMounted(() => {
  void loadMachineProfiles()
})

watch(proactiveCompanionReady, (ready) => {
  if (!proactiveCompanionEnabled.value) return
  if (!ready) {
    proactiveCompanionNextAt.value = 0
  }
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
  stopPagePolling()
  disposeSillyTavernInstallLifecycle()
  if (readGateTimer) { window.clearInterval(readGateTimer); readGateTimer = null }
  if (liveClockTimer) { window.clearInterval(liveClockTimer); liveClockTimer = null }
  welcomeCoverOpen.value = false
  emitWelcomeCoverState()
  window.removeEventListener('resize', updateViewportLabel)
  document.removeEventListener('visibilitychange', handlePageVisibilityChange)
  closeSensorStream()
  closePlayStream()
  closeAutoPilotStream()
  if (liquidGlassRebuildTimer) { window.clearTimeout(liquidGlassRebuildTimer); liquidGlassRebuildTimer = null }
  if (themeTransitionApplyTimer) { window.clearTimeout(themeTransitionApplyTimer); themeTransitionApplyTimer = null }
  if (themeTransitionDoneTimer) { window.clearTimeout(themeTransitionDoneTimer); themeTransitionDoneTimer = null }
  if (heroPointerFrame !== null) { window.cancelAnimationFrame(heroPointerFrame); heroPointerFrame = null }
  window.removeEventListener(ACTIVE_DEVICE_SYNC_EVENT, handleExternalActiveDevice as EventListener)
  systemThemeMedia.removeEventListener('change', handleSystemThemeChange)
  themeObserver?.disconnect()
  themeObserver = null
  flowDashboardResizeObserver?.disconnect()
  flowDashboardResizeObserver = null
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
.setup-page--welcome {
  --welcome-vpad: clamp(8px, 1.3vw, 16px);
  --welcome-hpad: clamp(10px, 1.5vw, 20px);
  max-width: 1280px;
  overflow: hidden;
  display: grid;
  align-items: stretch;
  border-radius: clamp(18px, 2vw, 24px);
}
:global(.main-content:has(.setup-page--welcome)) {
  padding: clamp(8px, 1.3vw, 16px) clamp(10px, 1.5vw, 20px) !important;
  padding-bottom: clamp(8px, 1.3vw, 16px) !important;
  overflow: hidden;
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
  align-items: center;
  min-width: 0;
  max-width: 100%;
  margin: 0 0 var(--s-4);
  isolation: isolate;
  overflow: hidden !important;
  border: 1px solid rgba(255,255,255,.72);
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
.flow-dashboard__now {
  display: flex;
  align-items: center;
  min-width: 0;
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
  font-weight: var(--fw-title);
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
  display: grid;
  align-items: stretch;
  min-width: 0;
  border: 1px solid rgba(255,255,255,.24);
  background: rgba(255,255,255,.28);
  color: var(--ink);
  text-align: left;
  font: inherit;
  line-height: 1.05;
  cursor: pointer;
  box-shadow: inset 0 1px 0 rgba(255,255,255,.42);
}
.flow-dashboard__tile--bars,
.flow-dashboard__tile--sensor {
  padding-right: 9px;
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
.flow-dashboard__battery-pair {
  display: grid;
  grid-template-columns: repeat(2, minmax(0, 1fr));
  align-items: stretch;
  min-width: 0;
  min-height: 0;
}
.flow-dashboard__battery-item {
  display: grid !important;
  align-items: stretch;
  min-width: 0;
  border: 1px solid rgba(120,140,160,.12);
  background: rgba(255,255,255,.3);
  color: var(--ink) !important;
  letter-spacing: 0 !important;
  text-transform: none !important;
}
.flow-dashboard__battery-item small {
  display: flex;
  align-items: center;
  color: var(--accent);
  font-size: 10px;
  font-weight: var(--fw-title);
  line-height: 1;
  white-space: nowrap;
}
.flow-dashboard__battery-item em {
  display: flex;
  align-items: center;
  justify-content: flex-end;
  min-width: 0;
  color: var(--ink);
  font-style: normal;
  font-weight: var(--fw-title);
  line-height: 1;
  text-align: right;
  white-space: nowrap;
  font-variant-numeric: tabular-nums;
}
.flow-dashboard__battery-item i {
  position: relative;
  display: block;
  height: 100%;
  border: 1px solid rgba(31,77,122,.34);
  background: rgba(255,255,255,.52);
  box-shadow: inset 0 0 0 1px rgba(255,255,255,.52);
  overflow: hidden;
}
.flow-dashboard__battery-item i::before {
  content: '';
  position: absolute;
  top: 2px;
  height: 3px;
  border-radius: 999px;
  background: rgba(31,77,122,.42);
}
.flow-dashboard__battery-item b {
  position: absolute;
  top: 2px;
  height: auto;
  min-height: 3px;
  border-radius: 5px;
  background: linear-gradient(180deg, #6ff4c8, #1dbd8f);
  transform-origin: center bottom;
  transition: transform 40ms linear, background .18s ease;
}
.flow-dashboard__battery-item i[data-tone='warn'] b { background: linear-gradient(180deg, #ffd477, #e6a13a); }
.flow-dashboard__battery-item i[data-tone='danger'] b { background: linear-gradient(180deg, #ff7d86, #c8324b); }
.flow-dashboard__battery-item i[data-tone='idle'] b { background: #94a5aa; opacity: .42; }
.flow-dashboard__tile--bars .flow-dashboard__battery-item:nth-child(2) i:not([data-tone='warn']):not([data-tone='danger']) b {
  background: linear-gradient(180deg, #d8b4fe, #7c5cff);
}
.flow-dashboard__tile-summary {
  margin-top: 1px;
  font-size: 10px !important;
  color: var(--muted) !important;
}
.flow-dashboard__actions {
  display: flex;
  align-items: center;
  justify-content: flex-end;
  min-width: 0;
  padding-left: 0;
}
.flow-dashboard__ghost,
.flow-dashboard__stop {
  border-radius: 999px;
  border: 1px solid rgba(120,140,160,.16);
  background: rgba(255,255,255,.32);
  color: #1f4d7a;
  font: inherit;
  cursor: pointer;
  white-space: nowrap;
  transition: transform .18s ease, background .18s ease, border-color .18s ease;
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
.setup-page[data-external-theme='dark'] .flow-dashboard__battery-item {
  background: rgba(255,255,255,.045);
  border-color: rgba(202,255,246,.1);
}
.setup-page[data-external-theme='dark'] .flow-dashboard__battery-item small { color: #7cf0d6; }
.setup-page[data-external-theme='dark'] .flow-dashboard__battery-item em { color: #f4fffd; }
.setup-page[data-external-theme='dark'] .flow-dashboard__battery-item i {
  border-color: rgba(202,255,246,.2);
  background: rgba(8,24,30,.42);
  box-shadow: inset 0 0 0 1px rgba(202,255,246,.08);
}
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
    grid-template-columns: minmax(154px, .9fr) repeat(2, minmax(156px, .66fr)) minmax(96px, .42fr) minmax(112px, auto);
  }
  .flow-dashboard__copy em,
  .flow-dashboard__tile > em,
  .flow-dashboard__tile-summary { display: none; }
  .flow-dashboard__battery-item {
    grid-template-columns: minmax(20px, auto) 24px;
  }
  .flow-dashboard__battery-item em {
    display: none;
  }
}
@media (max-width: 720px) {
  .console-header {
    display: grid;
    grid-template-columns: minmax(0, 1fr) auto;
    align-items: start;
    gap: 8px;
  }

  .console-header h1 {
    font-size: clamp(27px, 8vw, 32px);
    white-space: nowrap;
  }

  .console-header__actions {
    flex-wrap: nowrap;
  }

  .flow-dashboard {
    top: 8px !important;
    margin-left: -4px;
    margin-right: -4px;
    border-radius: 16px;
  }
  .flow-dashboard__copy em,
  .flow-dashboard__tile > em,
  .flow-dashboard__device-pill { display: none; }
  .flow-dashboard__tile { padding-inline: 7px; }
  .flow-dashboard__tile--bars,
  .flow-dashboard__tile--sensor { padding-right: 7px; }
  .flow-dashboard__actions { justify-content: stretch; }
  .flow-dashboard__ghost,
  .flow-dashboard__stop { flex: 1 1 0; }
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
.console-card--chat .chat-context { line-height: var(--lh-body); max-width: 720px; }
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
.output-rail .status-dot.online { background: #34c79a; box-shadow: 0 0 6px rgba(52, 199, 154, .6); }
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
/* 传感器校准：明确告诉用户这是玩法判定用的折算尺，而不只是显示条。 */
.sensor-scale { display: flex; flex-direction: column; gap: 12px; min-width: 0; padding: 14px 15px; border-radius: 16px; background: rgba(255, 255, 255, .44); border: 1px solid rgba(120, 140, 160, .18); box-shadow: inset 0 1px 0 rgba(255,255,255,.58); }
.sensor-scale__row { display: flex; align-items: flex-start; justify-content: space-between; gap: 10px; }
.sensor-scale__heading { display: flex; flex-direction: column; gap: 3px; min-width: 0; }
.sensor-scale__heading small { font-size: 11px; color: var(--muted); line-height: 1.4; }
.sensor-scale__name { font-size: var(--t-body-sm); font-weight: var(--fw-title); color: var(--ink); }
.sensor-scale__pills { display: flex; align-items: center; justify-content: flex-end; flex-wrap: wrap; gap: 8px; }
.sensor-scale__pill { display: inline-flex; align-items: center; padding: 4px 8px; border-radius: 999px; background: rgba(52, 199, 154, .16); color: #0b6b53; border: 1px solid rgba(52, 199, 154, .24); font-size: 11px; font-weight: 700; font-variant-numeric: tabular-nums; }
.sensor-scale__pill--warn { background: rgba(230, 161, 58, .18); color: #8a5a18; border-color: rgba(230, 161, 58, .28); }
.sensor-scale__slider { width: 100%; }
.sensor-scale__quick { display: grid; grid-template-columns: repeat(2, minmax(0, 1fr)); gap: 8px; width: 100%; }
.sensor-scale__preset { display: inline-flex; align-items: center; justify-content: center; width: 100%; min-width: 0; border: 1px solid rgba(120, 140, 160, .16); background: rgba(255,255,255,.44); color: #456273; border-radius: 999px; min-height: 32px; padding: 0 12px; font-size: 11px; font-variant-numeric: tabular-nums; cursor: pointer; transition: transform .18s ease, background .18s ease, border-color .18s ease, color .18s ease; }
.sensor-scale__preset:hover { transform: translateY(-1px); background: rgba(45, 140, 255, .08); border-color: rgba(45, 140, 255, .22); color: #1f4d7a; }
.sensor-scale__preset[data-active='true'] { background: rgba(52, 199, 154, .16); border-color: rgba(52, 199, 154, .28); color: #0b6b53; }
.sensor-scale[data-overflow='true'] { border-color: rgba(230, 161, 58, .24); background: linear-gradient(145deg, rgba(255, 214, 164, .18), rgba(255, 255, 255, .44)); }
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
  .console-card--chat .chat-chips--games,
  .console-card--chat .chat-chips--sensors { flex-wrap: wrap; overflow: visible; }
  .console-card--chat .chat-chips__compact-field { flex-direction: column; align-items: stretch; width: 100%; min-width: 0; }
  .console-card--chat .chat-chips__compact-select { width: 100%; }
  .console-card--chat .chat-chips--sensors .chat-chips__compact-field { flex-basis: 100%; }
  .console-card--chat .chat-chips__hint { width: 100%; max-width: none; justify-content: center; white-space: normal; }
  .play-running__micro-edit { grid-template-columns: 1fr; justify-items: flex-start; }
  .play-running__control-shelf { flex-direction: column; }
  .play-running__control-note { flex-basis: auto; }
  .play-running__advanced-toggle { width: 100%; min-width: 0; }
  .play-running__advanced-head { flex-direction: column; align-items: flex-start; }
}



/* Recent command timeline — also inside the chat card. */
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
.setup-page[data-external-theme='dark'] .command-row { background: rgba(8, 24, 30, .42); border-color: rgba(202, 255, 246, .12); }
.setup-page[data-external-theme='dark'] .command-row__action { color: #f4fffd; }
.setup-page[data-external-theme='dark'] .command-row__route { color: #9ff4bf; background: rgba(52, 199, 154, .18); }
.setup-page[data-external-theme='dark'] .command-row__status { background: rgba(52, 199, 154, .22); color: #9ff4bf; }
.setup-page[data-external-theme='dark'] .command-row__status[data-state='fail'] { background: rgba(230, 90, 90, .24); color: #f6a5a5; }
@media (max-width: 720px) {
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
.console-card--device-session .console-actions--bottom,
.console-card--bridge .console-actions--bottom { margin-top:auto; padding-top:var(--s-5); border-top: 1px solid rgba(107, 133, 140, .14); }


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
.sensor-rail .status-dot{width:8px;height:8px;border-radius:50%;display:inline-block;flex-shrink:0}.sensor-rail .status-dot.online{background:#34c79a;box-shadow:0 0 6px rgba(52,199,154,.6)}.sensor-rail .status-dot.offline{background:#cc4444}
.sensor-battery-card{display:grid;grid-template-columns:50px minmax(0,1fr);align-items:center;gap:12px;min-width:0;min-height:104px;padding:10px 12px;border-radius:16px;border:1px solid rgba(120,140,160,.15);background:linear-gradient(135deg,rgba(255,255,255,.58),rgba(255,255,255,.34)),rgba(255,255,255,.42);box-shadow:inset 0 1px 0 rgba(255,255,255,.62)}
.sensor-battery-card__gauge{position:relative;display:flex;flex-direction:column;align-items:center;justify-content:flex-end;width:48px;height:92px;filter:drop-shadow(0 8px 14px rgba(45,69,84,.12))}
.sensor-battery-card__cap{width:18px;height:5px;margin-bottom:3px;border-radius:4px 4px 1px 1px;background:rgba(31,77,122,.46);box-shadow:inset 0 1px rgba(255,255,255,.45)}
.sensor-battery-card__shell{position:relative;display:block;width:38px;height:82px;border:2px solid rgba(31,77,122,.42);border-radius:9px;background:linear-gradient(180deg,rgba(255,255,255,.72),rgba(255,255,255,.28));overflow:hidden;box-shadow:inset 0 0 0 1px rgba(255,255,255,.5),inset 0 -12px 18px rgba(31,77,122,.08)}
.sensor-battery-card__ticks{position:absolute;inset:6px 5px;background:repeating-linear-gradient(to top,rgba(31,77,122,.13) 0,rgba(31,77,122,.13) 1px,transparent 1px,transparent 13px);z-index:2;pointer-events:none}
.sensor-battery-card__fill{position:absolute;left:4px;right:4px;top:4px;bottom:4px;min-height:0;border-radius:5px;background:linear-gradient(180deg,#74f6cf,#1dbd8f);box-shadow:0 0 18px rgba(52,199,154,.34);transform-origin:center bottom;transition:transform 40ms linear,background .18s ease,box-shadow .18s ease}
.sensor-battery-card[data-tone="warn"] .sensor-battery-card__fill{background:linear-gradient(180deg,#ffe08a,#e6a13a);box-shadow:0 0 18px rgba(230,161,58,.34)}
.sensor-battery-card[data-tone="danger"]{border-color:rgba(220,90,96,.24);background:linear-gradient(135deg,rgba(255,245,245,.74),rgba(255,255,255,.38)),rgba(255,242,242,.42)}
.sensor-battery-card[data-tone="danger"] .sensor-battery-card__fill{background:linear-gradient(180deg,#ff8a92,#c8324b);box-shadow:0 0 22px rgba(220,90,96,.42)}
.sensor-battery-card[data-tone="idle"] .sensor-battery-card__fill{background:#94a5aa;box-shadow:none;opacity:.42}
.sensor-battery-card[data-active="true"] .sensor-battery-card__shell{animation:sensorBatteryWake 1.6s ease-in-out infinite}
.sensor-battery-card__copy{display:flex;flex-direction:column;gap:4px;min-width:0}
.sensor-battery-card__copy span{font-size:10px;font-weight:var(--fw-title);letter-spacing:.16em;text-transform:uppercase;color:var(--accent)}
.sensor-battery-card__copy strong{color:var(--ink);font-size:clamp(26px,3.3vw,38px);line-height:1;font-weight:800;font-variant-numeric:tabular-nums}
.sensor-battery-card__copy em{font-style:normal;color:var(--muted);font-size:11px;line-height:1.35;font-variant-numeric:tabular-nums;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
.sensor-rail[data-tone="danger"]{border-color:rgba(220,90,96,.4);background:linear-gradient(118deg,rgba(220,90,96,.12),rgba(255,255,255,.32) 50%,rgba(220,90,96,.08)),rgba(255,250,250,.5)}
.sensor-rail__spark{display:block;width:100%;height:22px;margin-top:var(--s-1);opacity:.85}.sensor-rail__spark--sp{fill:none;stroke:#34c79a;stroke-width:1.2}.sensor-rail__spark--tt{fill:none;stroke:#2260a4;stroke-width:1.2}
/* 暗色主题跟随顶部 HUD 的玻璃质感 */
.setup-page[data-external-theme="dark"] .sensor-rail{background:linear-gradient(118deg,rgba(52,199,154,.12),rgba(8,24,30,.42) 50%,rgba(34,96,164,.12)),rgba(8,24,30,.42);border-color:rgba(202,255,246,.18);box-shadow:inset 0 0 0 1px rgba(202,255,246,.12),0 6px 16px rgba(0,0,0,.28)}.setup-page[data-external-theme="dark"] .sensor-rail__title{color:#f4fffd}.setup-page[data-external-theme="dark"] .sensor-rail__id{background:rgba(174,198,240,.16);color:#9cc0ff}.setup-page[data-external-theme="dark"] .sensor-battery-card,.setup-page[data-external-theme="dark"] .sensor-rail__tempo{background:rgba(255,255,255,.05);border-color:rgba(202,255,246,.1);box-shadow:inset 0 1px 0 rgba(202,255,246,.06)}.setup-page[data-external-theme="dark"] .sensor-battery-card__copy strong,.setup-page[data-external-theme="dark"] .sensor-rail__tempo strong{color:#f4fffd}.setup-page[data-external-theme="dark"] .sensor-battery-card__copy em,.setup-page[data-external-theme="dark"] .sensor-rail__tempo em{color:#9bb1b7}.setup-page[data-external-theme="dark"] .sensor-battery-card__shell{border-color:rgba(202,255,246,.28);background:linear-gradient(180deg,rgba(255,255,255,.1),rgba(255,255,255,.03))}
@media (max-width: 1120px) {
  .sensor-rail{grid-template-columns:1fr;grid-template-areas:"main" "visuals" "scale"}
}
@media (max-width: 620px) {
  .sensor-battery-card{min-height:96px}
}
@keyframes sensorBatteryWake{0%,100%{box-shadow:inset 0 0 0 1px rgba(255,255,255,.5),inset 0 -12px 18px rgba(31,77,122,.08)}50%{box-shadow:inset 0 0 0 1px rgba(255,255,255,.72),0 0 18px rgba(52,199,154,.18)}}
@keyframes sensorbeat{0%,100%{transform:scale(1)}50%{transform:scale(1.5)}}
/* 小念安全上限 —— 复用玻璃卡片质感 + device-mode-chip 标签 */
.ceiling-rail{display:grid;grid-template-columns:minmax(0,1fr) minmax(0,1.6fr) auto;align-items:center;gap:var(--s-3);padding:var(--s-3) var(--s-4);border:1px solid rgba(120,140,160,.22);border-radius:14px;background:linear-gradient(118deg,rgba(255,180,150,.12),rgba(255,255,255,.34) 50%,rgba(108,78,201,.08)),rgba(255,255,255,.48);box-shadow:inset 0 0 0 1px rgba(255,255,255,.34),0 6px 16px rgba(45,69,84,.08)}
.ceiling-rail[data-tone="warn"]{background:linear-gradient(118deg,rgba(230,161,58,.12),rgba(255,255,255,.34) 50%,rgba(108,78,201,.08)),rgba(255,255,255,.48)}.ceiling-rail[data-tone="danger"]{border-color:rgba(220,90,96,.4);background:linear-gradient(118deg,rgba(220,90,96,.12),rgba(255,255,255,.32) 50%,rgba(220,90,96,.08)),rgba(255,250,250,.5)}
.ceiling-rail[data-open="true"]{grid-template-columns:1fr}.ceiling-rail[data-open="true"] .ceiling-rail__main,.ceiling-rail[data-open="true"] .ceiling-rail__actions{grid-column:1}.ceiling-rail[data-open="true"] .ceiling-rail__meta{grid-column:1;margin-top:var(--s-2)}
.ceiling-rail__save{border:1px solid rgba(8,123,117,.3);background:rgba(52,199,154,.16);color:#0b6b53;border-radius:8px;padding:var(--s-1) var(--s-3);font-size:var(--t-eyebrow);cursor:pointer}.ceiling-rail__save:disabled{opacity:.5;cursor:not-allowed}
/* 超出绿色安全区的封顶值：把 chip 渲染成琥珀/红，一眼看出调猛了 */
/* 电击 chip 用紫调子区分能力色，仍保留绿/琥珀/红的强度语义 */
/* 展开后的调节面板：紧凑、贴卡片底 */
.ceiling-drop{grid-column:1;margin-top:var(--s-2);padding:var(--s-3);border-radius:12px;background:rgba(255,255,255,.42);border:1px solid rgba(120,140,160,.18);display:flex;flex-wrap:wrap;gap:var(--s-3)}.ceiling-drop__col{flex:1 1 200px;display:flex;align-items:center;gap:var(--s-2)}
.ceiling-drop__label{font-size:var(--t-eyebrow);color:#2f4855;width:120px;flex-shrink:0;font-variant-numeric:tabular-nums}.ceiling-drop__slider{flex:1;accent-color:#34c79a}.ceiling-drop__slider--shock{accent-color:#b06ad6}
.ceiling-drop__col--nums{flex:1 1 100%}.ceiling-drop__field{display:inline-flex;align-items:center;gap:var(--s-1);font-size:var(--t-eyebrow);color:#2f4855;margin-right:var(--s-3)}.ceiling-drop__num{width:82px;background:rgba(255,255,255,.6);border:1px solid rgba(120,140,160,.22);color:var(--ink);border-radius:8px;padding:var(--s-1) var(--s-2);font-size:var(--t-eyebrow);font-variant-numeric:tabular-nums}.ceiling-drop__reset{margin-left:auto;background:rgba(255,255,255,.45);border:1px solid rgba(120,140,160,.22);color:#2f4855;border-radius:8px;padding:var(--s-1) var(--s-3);font-size:var(--t-eyebrow);cursor:pointer}
.ceiling-drop__note{flex:1 1 100%;margin:var(--s-1) 0 0;font-size:var(--t-caption);color:var(--muted);line-height:var(--lh-body)}
/* 暗色主题跟随顶部 HUD 的玻璃质感 */
.setup-page[data-external-theme="dark"] .ceiling-rail{background:linear-gradient(118deg,rgba(8,123,117,.12),rgba(8,24,30,.42) 50%,rgba(108,78,201,.12)),rgba(8,24,30,.42);border-color:rgba(202,255,246,.18);box-shadow:inset 0 0 0 1px rgba(202,255,246,.12),0 6px 16px rgba(0,0,0,.28)}.setup-page[data-external-theme="dark"] .ceiling-rail__title,.setup-page[data-external-theme="dark"] .ceiling-rail__id{color:#f4fffd}.setup-page[data-external-theme="dark"] .ceiling-rail__id{color:#9bb1b7}.setup-page[data-external-theme="dark"] .ceiling-drop{background:rgba(8,24,30,.42);border-color:rgba(202,255,246,.12)}.setup-page[data-external-theme="dark"] .ceiling-drop__label,.setup-page[data-external-theme="dark"] .ceiling-drop__field,.setup-page[data-external-theme="dark"] .ceiling-rail__toggle{color:#cfeee6}.setup-page[data-external-theme="dark"] .ceiling-drop__num{background:rgba(8,24,30,.6);color:#f4fffd}
/* 安全上限标尺 */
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
}
@media (max-width: 720px){
  .play-running{padding:16px}
  .play-running__hero{flex-direction:column;align-items:stretch}
  .play-running__actions{justify-content:flex-start}
  .play-running__title{white-space:normal}
  .play-running__stats,.play-running__tunables{grid-template-columns:1fr}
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
  flex: 0 0 auto;
  min-width: 146px;
  max-width: 190px;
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
.output-battery-card[data-tone='ok'] .sensor-battery-card__fill,
.output-battery-card[data-tone='idle'] .sensor-battery-card__fill {
  background: linear-gradient(180deg, #74f6cf, #1dbd8f);
}
.output-battery-card:nth-child(2):not([data-tone='warn']):not([data-tone='danger']) .sensor-battery-card__fill {
  background: linear-gradient(180deg, #d8b4fe, #7c5cff);
}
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
.flow-panel[data-panel='output'] .flow-panel__battery-grid--output,
.flow-panel[data-panel='sensor'] .flow-panel__battery-grid {
  grid-template-columns: repeat(3, minmax(0, 1fr));
  gap: 8px;
}
.flow-panel[data-panel='output'] .sensor-battery-card--panel,
.flow-panel[data-panel='sensor'] .sensor-battery-card--panel {
  grid-template-columns: 42px minmax(0, 1fr);
  gap: 10px;
  min-height: 76px;
  padding: 8px 10px;
  border-radius: 14px;
}
.flow-panel[data-panel='output'] .sensor-battery-card__gauge,
.flow-panel[data-panel='sensor'] .sensor-battery-card__gauge {
  width: 40px;
  height: 62px;
  filter: none;
}
.flow-panel[data-panel='output'] .sensor-battery-card__cap,
.flow-panel[data-panel='sensor'] .sensor-battery-card__cap {
  width: 14px;
  height: 4px;
  margin-bottom: 2px;
}
.flow-panel[data-panel='output'] .sensor-battery-card__shell,
.flow-panel[data-panel='sensor'] .sensor-battery-card__shell {
  width: 30px;
  height: 54px;
  border-width: 1px;
  border-radius: 8px;
}
.flow-panel[data-panel='output'] .sensor-battery-card__ticks,
.flow-panel[data-panel='sensor'] .sensor-battery-card__ticks {
  inset: 5px 4px;
  background: repeating-linear-gradient(to top, rgba(31,77,122,.13) 0, rgba(31,77,122,.13) 1px, transparent 1px, transparent 10px);
}
.flow-panel[data-panel='output'] .sensor-battery-card__fill,
.flow-panel[data-panel='sensor'] .sensor-battery-card__fill {
  left: 3px;
  right: 3px;
  bottom: 3px;
  border-radius: 4px;
}
.flow-panel[data-panel='output'] .sensor-battery-card__copy,
.flow-panel[data-panel='sensor'] .sensor-battery-card__copy {
  gap: 2px;
}
.flow-panel[data-panel='output'] .sensor-battery-card__copy strong,
.flow-panel[data-panel='sensor'] .sensor-battery-card__copy strong {
  font-size: 19px;
}
.flow-panel[data-panel='output'] .sensor-battery-card__copy em,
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
.flow-panel[data-panel='stack'] {
  width: min(var(--flow-panel-width), 100%);
  margin: -14px auto var(--s-3);
  padding: 10px;
  grid-template-columns: repeat(2, minmax(0, 1fr));
  background:
    radial-gradient(80% 150% at 10% -34%, rgba(255,255,255,.86), rgba(255,255,255,.24) 40%, transparent 68%),
    radial-gradient(52% 110% at 92% 116%, rgba(45,140,255,.14), transparent 64%),
    linear-gradient(126deg, rgba(255,255,255,.68), rgba(236,248,247,.46) 52%, rgba(226,242,250,.36));
}
.flow-panel[data-panel='stack']::before {
  background:
    radial-gradient(52% 170% at var(--cockpit-light-x) var(--cockpit-light-y), rgba(255,255,255,.76), rgba(255,255,255,.18) 34%, transparent 66%),
    linear-gradient(108deg, transparent 0%, rgba(255,255,255,.3) 24%, rgba(172,217,255,.14) 48%, transparent 72%);
}
.flow-panel[data-panel='stack'] .flow-panel__pane {
  position: relative;
  z-index: 3;
  display: flex;
  flex-direction: column;
  min-width: 0;
  padding: 10px;
  border: 1px solid rgba(255,255,255,.34);
  border-radius: 16px;
  background:
    linear-gradient(180deg, rgba(255,255,255,.34), rgba(255,255,255,.16)),
    rgba(255,255,255,.08);
  box-shadow:
    inset 0 1px 0 rgba(255,255,255,.6),
    inset 0 -1px rgba(58,92,110,.06);
}
.flow-panel[data-panel='stack'] .flow-panel__pane > .flow-panel__head {
  margin-bottom: 8px;
}
.flow-panel[data-panel='stack'] .flow-panel__pane > :not(.flow-panel__head) {
  flex: 1 1 auto;
}
.flow-panel[data-panel='stack'] .flow-panel__device-card,
.flow-panel[data-panel='stack'] .flow-panel__device-picker,
.flow-panel[data-panel='stack'] .flow-panel__device-actions,
.flow-panel[data-panel='stack'] .flow-panel__device-empty,
.flow-panel[data-panel='stack'] .flow-panel__meter,
.flow-panel[data-panel='stack'] .flow-panel__status,
.flow-panel[data-panel='stack'] .flow-panel__calibration,
.flow-panel[data-panel='stack'] .flow-panel__command-grid,
.flow-panel[data-panel='stack'] .flow-panel__empty,
.flow-panel[data-panel='stack'] .sensor-battery-card--panel,
.flow-panel[data-panel='stack'] .sensor-rail__tempo--panel,
.flow-panel[data-panel='stack'] .sensor-scale {
  border-color: rgba(120,140,160,.11);
  background: rgba(255,255,255,.28);
  box-shadow: inset 0 1px 0 rgba(255,255,255,.42);
  backdrop-filter: none;
  -webkit-backdrop-filter: none;
}
.flow-panel__pane[data-panel='device'] .flow-panel__device {
  grid-template-columns: repeat(3, minmax(0, 1fr));
}
.flow-panel__pane[data-panel='device'] .flow-panel__device-picker,
.flow-panel__pane[data-panel='device'] .flow-panel__device-actions {
  grid-column: 1 / -1;
}
.flow-panel__pane[data-panel='device'] .flow-panel__device-actions {
  justify-content: flex-start;
  flex-wrap: wrap;
}
.flow-panel__pane[data-panel='output'] .flow-panel__battery-grid--output,
.flow-panel__pane[data-panel='sensor'] .flow-panel__battery-grid {
  grid-template-columns: repeat(3, minmax(0, 1fr));
  gap: 8px;
}
.flow-panel__pane[data-panel='output'] .sensor-battery-card--panel,
.flow-panel__pane[data-panel='sensor'] .sensor-battery-card--panel {
  grid-template-columns: 42px minmax(0, 1fr);
  gap: 10px;
  min-height: 76px;
  padding: 8px 10px;
  border-radius: 14px;
}
.flow-panel__pane[data-panel='output'] .sensor-battery-card__gauge,
.flow-panel__pane[data-panel='sensor'] .sensor-battery-card__gauge {
  width: 40px;
  height: 62px;
  filter: none;
}
.flow-panel__pane[data-panel='output'] .sensor-battery-card__cap,
.flow-panel__pane[data-panel='sensor'] .sensor-battery-card__cap {
  width: 14px;
  height: 4px;
  margin-bottom: 2px;
}
.flow-panel__pane[data-panel='output'] .sensor-battery-card__shell,
.flow-panel__pane[data-panel='sensor'] .sensor-battery-card__shell {
  width: 30px;
  height: 54px;
  border-width: 1px;
  border-radius: 8px;
}
.flow-panel__pane[data-panel='output'] .sensor-battery-card__ticks,
.flow-panel__pane[data-panel='sensor'] .sensor-battery-card__ticks {
  inset: 5px 4px;
  background: repeating-linear-gradient(to top, rgba(31,77,122,.13) 0, rgba(31,77,122,.13) 1px, transparent 1px, transparent 10px);
}
.flow-panel__pane[data-panel='output'] .sensor-battery-card__fill,
.flow-panel__pane[data-panel='sensor'] .sensor-battery-card__fill {
  left: 3px;
  right: 3px;
  bottom: 3px;
  border-radius: 4px;
}
.flow-panel__pane[data-panel='output'] .sensor-battery-card__copy,
.flow-panel__pane[data-panel='sensor'] .sensor-battery-card__copy {
  gap: 2px;
}
.flow-panel__pane[data-panel='output'] .sensor-battery-card__copy strong,
.flow-panel__pane[data-panel='sensor'] .sensor-battery-card__copy strong {
  font-size: 19px;
}
.flow-panel__pane[data-panel='output'] .sensor-battery-card__copy em,
.flow-panel__pane[data-panel='sensor'] .sensor-rail__tempo em {
  font-size: 10px;
}
.flow-panel__pane[data-panel='sensor'] .sensor-rail__tempo--panel {
  min-height: 58px;
  padding: 6px 8px;
  border-radius: 12px;
  gap: 1px;
}
.flow-panel__pane[data-panel='sensor'] .sensor-rail__tempo span {
  font-size: 9px;
}
.flow-panel__pane[data-panel='sensor'] .sensor-rail__tempo strong {
  font-size: 13px;
  line-height: 1.05;
}
.flow-panel__pane[data-panel='sensor'] .sensor-rail__spark {
  display: none;
}
.flow-panel__pane[data-panel='sensor'] .flow-panel__calibration {
  margin-top: 5px;
  padding: 7px;
}
.flow-panel__pane[data-panel='sensor'] .flow-panel__calibration-head {
  margin-bottom: 5px;
  gap: 6px;
  overflow: hidden;
}
.flow-panel__pane[data-panel='sensor'] .flow-panel__calibration-head span {
  min-width: 0;
  white-space: nowrap;
  overflow: hidden;
  text-overflow: ellipsis;
}
.flow-panel__pane[data-panel='sensor'] .sensor-rail__scale-body--panel {
  grid-template-columns: repeat(2, minmax(0, 1fr));
  gap: 5px;
}
.flow-panel__pane[data-panel='sensor'] .sensor-rail__scale-body--panel .sensor-scale {
  gap: 5px;
  padding: 7px 8px;
  border-radius: 12px;
}
.flow-panel__pane[data-panel='sensor'] .sensor-scale__row {
  align-items: center;
}
.flow-panel__pane[data-panel='sensor'] .sensor-scale__heading small {
  display: none;
}
.flow-panel__pane[data-panel='sensor'] .sensor-scale__pill {
  padding: 2px 6px;
  font-size: 10px;
}
.flow-panel__pane[data-panel='sensor'] .sensor-scale__slider {
  height: 20px;
}
.flow-panel__pane[data-panel='sensor'] .sensor-scale__quick--panel {
  grid-template-columns: repeat(4, minmax(0, 1fr));
  gap: 4px;
}
.flow-panel__pane[data-panel='sensor'] .sensor-scale__preset--panel {
  min-height: 24px;
  padding: 0 6px;
  font-size: 10px;
}
.flow-panel__pane[data-panel='safety'] .ceiling-drop--panel {
  margin-top: 0;
  padding: 8px;
  gap: 8px;
}
.flow-panel__pane[data-panel='safety'] .ceiling-drop__col {
  flex-basis: 100%;
}
.flow-panel__pane[data-panel='safety'] .ceiling-drop__note {
  display: none;
}
.flow-panel__pane[data-panel='commands'] .flow-panel__command-list {
  max-height: 104px;
}
.flow-panel__pane[data-panel='commands'] .flow-panel__command-grid {
  margin-bottom: 6px;
}
.flow-panel__pane[data-panel='commands'] .flow-panel__command-grid span {
  padding: 6px 8px;
}

.quick-dock,
.sensor-strip,
.output-rail--merged,
.sensor-rail--merged,
.ceiling-rail--merged {
  border: 1px solid rgba(120,140,160,.16);
  background: linear-gradient(118deg, rgba(255,255,255,.58), rgba(235,247,246,.42));
  box-shadow: inset 0 1px 0 rgba(255,255,255,.62), 0 8px 18px rgba(45,69,84,.07);
}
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
.ceiling-rail[data-tone='warn'] .ceiling-rail__merged-bars i[data-kind='strength'] b,
.ceiling-rail[data-tone='warn'] .ceiling-rail__merged-bars i[data-kind='shock'] b { background: linear-gradient(180deg, #ffd477, #e6a13a); }
.ceiling-rail[data-tone='danger'] .ceiling-rail__merged-bars i[data-kind='strength'] b,
.ceiling-rail[data-tone='danger'] .ceiling-rail__merged-bars i[data-kind='shock'] b { background: linear-gradient(180deg, #ff7d86, #c8324b); }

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
.setup-page[data-external-theme='dark'] .flow-panel[data-panel='stack'] {
  background:
    radial-gradient(86% 155% at 10% -34%, rgba(202,255,246,.2), rgba(202,255,246,.06) 40%, transparent 68%),
    radial-gradient(58% 120% at 94% 116%, rgba(45,140,255,.16), transparent 66%),
    linear-gradient(126deg, rgba(8,24,30,.68), rgba(10,36,48,.5) 52%, rgba(12,50,62,.44));
}
.setup-page[data-external-theme='dark'] .flow-panel[data-panel='stack'] .flow-panel__pane {
  border-color: rgba(202,255,246,.12);
  background:
    linear-gradient(180deg, rgba(255,255,255,.075), rgba(255,255,255,.028)),
    rgba(8,24,30,.08);
  box-shadow:
    inset 0 1px 0 rgba(202,255,246,.08),
    inset 0 -1px rgba(0,0,0,.18);
}
.setup-page[data-external-theme='dark'] .flow-panel[data-panel='stack'] .flow-panel__device-card,
.setup-page[data-external-theme='dark'] .flow-panel[data-panel='stack'] .flow-panel__device-picker,
.setup-page[data-external-theme='dark'] .flow-panel[data-panel='stack'] .flow-panel__device-actions,
.setup-page[data-external-theme='dark'] .flow-panel[data-panel='stack'] .flow-panel__device-empty,
.setup-page[data-external-theme='dark'] .flow-panel[data-panel='stack'] .flow-panel__meter,
.setup-page[data-external-theme='dark'] .flow-panel[data-panel='stack'] .flow-panel__status,
.setup-page[data-external-theme='dark'] .flow-panel[data-panel='stack'] .flow-panel__calibration,
.setup-page[data-external-theme='dark'] .flow-panel[data-panel='stack'] .flow-panel__command-grid,
.setup-page[data-external-theme='dark'] .flow-panel[data-panel='stack'] .flow-panel__empty,
.setup-page[data-external-theme='dark'] .flow-panel[data-panel='stack'] .sensor-battery-card--panel,
.setup-page[data-external-theme='dark'] .flow-panel[data-panel='stack'] .sensor-rail__tempo--panel,
.setup-page[data-external-theme='dark'] .flow-panel[data-panel='stack'] .sensor-scale {
  border-color: rgba(202,255,246,.08);
  background: rgba(255,255,255,.035);
  box-shadow: inset 0 1px 0 rgba(202,255,246,.055);
}
@media (max-width: 1100px) {
  .flow-panel[data-panel='stack'] {
    grid-template-columns: 1fr;
    width: 100%;
  }
  .flow-panel__device { grid-template-columns: repeat(2, minmax(0, 1fr)); }
  .flow-panel__device-picker,
  .flow-panel__device-actions { grid-column: 1 / -1; }
  .flow-panel__device-actions { justify-content: flex-start; flex-wrap: wrap; }
  .sensor-strip { grid-template-columns: minmax(112px, .5fr) minmax(220px, 1fr) repeat(2, auto); }
}
@media (max-width: 720px) {
  .flow-panel { top: 86px !important; }
  .flow-panel[data-panel='stack'] {
    gap: 8px;
    padding: 8px;
  }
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
.play-strip {
  display: grid;
  align-items: center;
  border: 1px solid rgba(120,140,160,.14);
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
.play-strip__sensor-tools {
  grid-column: auto;
  display: grid;
  grid-template-columns: auto minmax(128px, 1fr) auto auto auto;
  align-items: center;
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
.play-strip__autopilot-status {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  min-height: 30px;
  min-width: 0;
  max-width: 138px;
  padding: 0 9px;
  border-radius: 999px;
  border: 1px solid rgba(120,140,160,.14);
  background: rgba(255,255,255,.44);
  color: #1f4d7a;
  font-size: 11px;
  font-variant-numeric: tabular-nums;
  white-space: nowrap;
  overflow: hidden;
  text-overflow: ellipsis;
}
.play-strip__autopilot-status[data-tone='on'] {
  color: #0b6b53;
  border-color: rgba(52,199,154,.24);
  background: rgba(52,199,154,.14);
}
.play-strip__autopilot-status[data-tone='warn'] {
  color: #8a5a18;
  border-color: rgba(230,161,58,.24);
  background: rgba(230,161,58,.14);
}
.play-strip__autopilot-status[data-tone='off'] {
  color: #8a4750;
  border-color: rgba(220,90,96,.2);
  background: rgba(220,90,96,.1);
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
.setup-page[data-external-theme='dark'] .play-strip__autopilot-status {
  color: #cfeee6;
  border-color: rgba(202,255,246,.1);
  background: rgba(255,255,255,.05);
}
.setup-page[data-external-theme='dark'] .play-strip__autopilot-status[data-tone='on'] {
  color: #9ff4bf;
  border-color: rgba(52,199,154,.24);
  background: rgba(52,199,154,.14);
}
.setup-page[data-external-theme='dark'] .play-strip__autopilot-status[data-tone='warn'] {
  color: #ffd18a;
  border-color: rgba(230,161,58,.24);
  background: rgba(230,161,58,.16);
}
.setup-page[data-external-theme='dark'] .play-strip__autopilot-status[data-tone='off'] {
  color: #ffb5bf;
  border-color: rgba(220,90,96,.22);
  background: rgba(220,90,96,.14);
}
@media (max-width: 1180px) {
  .play-strip {
    grid-template-columns: auto minmax(132px, 1fr) auto minmax(236px, 1.05fr);
  }
  .play-strip__sensor-tools {
    grid-template-columns: auto minmax(96px, 1fr) repeat(3, auto);
  }
  .play-strip__sensor-tools .sensor-strip__button {
    padding: 0 8px;
  }
}
@media (max-width: 760px) {
  .play-strip {
    grid-template-columns: auto minmax(128px, 1fr) auto;
  }
  .play-strip__sensor-tools {
    grid-column: 1 / -1;
    grid-template-columns: auto minmax(132px, 1fr) repeat(3, auto);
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

/* The top cockpit uses compact batteries for live output and pressure sensing; safety remains a slim control rail. */
.compact-state-lane .output-rail__meters i[data-tone='warn'] b,
.compact-state-lane .ceiling-rail[data-tone='warn'] .ceiling-rail__merged-bars b {
  background: linear-gradient(90deg, #ffd477, #e6a13a);
}
.compact-state-lane .output-rail__meters i[data-tone='danger'] b,
.compact-state-lane .ceiling-rail[data-tone='danger'] .ceiling-rail__merged-bars b {
  background: linear-gradient(90deg, #ff7d86, #c8324b);
}

.welcome-cover {
  position: relative;
  height: 100%;
  min-height: 0;
  max-height: 100%;
  display: grid;
  overflow: hidden;
  border-radius: 28px;
  border: 1px solid rgba(95, 59, 24, .24);
  box-shadow:
    0 30px 90px rgba(55, 38, 22, .15),
    inset 0 1px 0 rgba(255,255,255,.78),
    inset 0 -1px rgba(95,59,24,.11);
}
.welcome-cover::before,
.welcome-cover::after {
  content: '';
  position: absolute;
  pointer-events: none;
  z-index: 0;
}
.welcome-cover::before {
  width: min(36vw, 420px);
  aspect-ratio: 1;
  right: clamp(42px, 8vw, 118px);
  top: clamp(48px, 10svh, 96px);
  border: 1px solid rgba(95, 59, 24, .13);
  border-radius: 50%;
  box-shadow:
    inset 0 0 0 22px rgba(255,255,255,.18),
    0 0 0 1px rgba(255,255,255,.28);
  opacity: .86;
}
.welcome-cover::after {
  left: clamp(18px, 2.6vw, 36px);
  right: clamp(18px, 2.6vw, 36px);
  bottom: clamp(48px, 9svh, 88px);
  height: 1px;
  background: linear-gradient(90deg, rgba(95,59,24,.02), rgba(95,59,24,.32), rgba(95,59,24,.04));
}
.welcome-cover__grain {
  position: absolute;
  inset: 0;
  pointer-events: none;
  opacity: .24;
  background:
    linear-gradient(90deg, rgba(95,59,24,.045) 1px, transparent 1px) 0 0 / 112px 100%,
    linear-gradient(180deg, rgba(95,59,24,.035) 1px, transparent 1px) 0 0 / 100% 86px,
    radial-gradient(circle at 28% 16%, rgba(255,255,255,.52), transparent 30%);
  mix-blend-mode: multiply;
}
.welcome-cover__topline,
.welcome-cover__stage,
.welcome-cover__ribbon {
  position: relative;
  z-index: 1;
}
.welcome-cover__topline {
  display: flex;
  justify-content: space-between;
  gap: 18px;
  color: #4b3323;
  font-weight: 720;
  letter-spacing: .34em;
  text-transform: uppercase;
  border-bottom: 1px solid rgba(95,59,24,.13);
}
.welcome-cover__topline em {
  color: #8a5428;
  font-style: normal;
  letter-spacing: .18em;
}
.welcome-cover__stage {
  display: grid;
  min-height: 0;
}
.welcome-cover__copy {
  min-width: 0;
  align-self: stretch;
  display: flex;
  flex-direction: column;
  min-height: 0;
  overflow: visible;
  padding-right: 4px;
  scrollbar-width: thin;
}
.welcome-cover__kicker {
  display: block;
  color: #9f5621;
  font-weight: 780;
  letter-spacing: .26em;
  text-transform: uppercase;
}
.welcome-cover h2 {
  margin: 0;
  color: #20150c;
  font-family: 'Songti SC', 'STSong', 'Noto Serif SC', Georgia, serif;
  font-weight: 430;
}
.welcome-cover h2 span {
  display: block;
}
.welcome-cover__copy p {
  max-width: 610px;
  margin: clamp(8px, 1.4svh, 14px) 0 0;
  color: #5e4934;
  font-size: clamp(11px, min(1.08vw, 1.75svh), 14px);
  line-height: 1.76;
}
.welcome-cover__promise {
  display: grid;
  grid-template-columns: repeat(3, minmax(0, 1fr));
}
.welcome-cover__promise span {
  min-width: 0;
  padding: clamp(5px, 1svh, 8px) 0;
  border-top: 1px solid rgba(95,59,24,.22);
  border-bottom: 1px solid rgba(255,255,255,.46);
  line-height: 1.35;
  white-space: nowrap;
  overflow: hidden;
  text-overflow: ellipsis;
}
.welcome-cover__promise b {
  margin-right: 5px;
  color: #1f150d;
  font-weight: 850;
}
.welcome-cover__legal > strong {
  display: block;
  font-weight: 850;
  letter-spacing: .02em;
}
.welcome-cover__legal > p {
  max-width: none;
  margin: clamp(4px, .75svh, 6px) 0 0;
}
.welcome-cover__actions {
  display: flex;
  flex-wrap: wrap;
  padding-top: 0;
}
.welcome-cover__primary,
.welcome-cover__secondary {
  flex: 0 1 auto;
  min-width: max-content;
  padding: 0 clamp(10px, 1.25vw, 14px);
  border-radius: 999px;
  font: inherit;
  font-weight: 760;
  letter-spacing: .03em;
  cursor: pointer;
  transition: transform .18s ease, box-shadow .18s ease, background .18s ease, border-color .18s ease;
}
.welcome-cover__primary {
  border: 1px solid #7a431e;
  background: linear-gradient(135deg, #8f4d20, #c66d2b);
  color: #fff9ef;
  box-shadow: 0 12px 28px rgba(130, 70, 28, .2), inset 0 1px 0 rgba(255,255,255,.24);
}
.welcome-cover__secondary {
  border: 1px solid rgba(95, 59, 24, .24);
  background: rgba(255, 252, 247, .34);
  color: #51331b;
}
.welcome-cover__primary:hover,
.welcome-cover__secondary:hover {
  transform: translateY(-1px);
}
.welcome-cover__object {
  min-width: 0;
  border: 1px solid rgba(95, 59, 24, .22);
  align-self: stretch;
}
.welcome-cover__seal {
  display: grid;
  place-items: center;
  aspect-ratio: 1;
  border-radius: 50%;
  border: 1px solid rgba(95,59,24,.36);
  background:
    radial-gradient(circle at 36% 26%, rgba(255,255,255,.92), transparent 28%),
    conic-gradient(from 210deg, #f8e6c9, #b96c2d, #f1c58b, #7a4322, #f8e6c9);
  color: rgba(49,30,15,.8);
  font-family: 'Times New Roman', serif;
  letter-spacing: -.08em;
}
.welcome-cover__object dl {
  display: grid;
  gap: 1px;
  margin: 0;
  overflow: hidden;
  border: 1px solid rgba(95,59,24,.16);
}
.welcome-cover__object div {
  display: flex;
  justify-content: space-between;
  gap: 12px;
}
.welcome-cover__object dt,
.welcome-cover__object dd {
  margin: 0;
}
.welcome-cover__object dt {
  color: #7e5b3a;
}
.welcome-cover__object dd {
  color: #2a1a0f;
  font-weight: 820;
  text-align: right;
}
.welcome-cover__ribbon article:last-child {
  border-right: 0;
}
.welcome-cover__ribbon p,
.welcome-cover__ribbon a,
.welcome-cover__ribbon-action {
  margin: clamp(2px, .55svh, 4px) 0 0;
  color: #5f4933;
  font-size: clamp(8.5px, 1.38svh, 10px);
  line-height: 1.32;
  display: -webkit-box;
  -webkit-line-clamp: 2;
  -webkit-box-orient: vertical;
  overflow: hidden;
}
.welcome-cover__ribbon a {
  display: inline-flex;
  color: #7a431e;
  font-weight: 750;
  text-decoration: none;
}
.welcome-cover__legal-layer {
  position: absolute;
  z-index: 5;
  display: grid;
  border-top: 1px solid rgba(32, 21, 12, .7);
  border-bottom: 1px solid rgba(32, 21, 12, .24);
  color: #1e150e;
}
.welcome-cover__legal-layer-kicker {
  font-weight: 860;
}
.welcome-cover__legal-meta > strong {
  color: #1f150d;
  font-size: clamp(10px, .8vw, 12px);
  font-weight: 760;
  letter-spacing: .16em;
  opacity: .42;
  white-space: nowrap;
}
.welcome-cover__legal-lines {
  align-content: start;
  scrollbar-width: thin;
}
.welcome-cover__legal-lines p {
  margin: 0;
}
.welcome-cover__legal-ack {
  border: 1px solid rgba(32, 21, 12, .5);
  font: inherit;
  font-size: 12px;
  font-weight: 760;
  cursor: pointer;
}
.welcome-cover__legal-close {
  position: absolute;
  width: 28px;
  height: 28px;
  border: 0;
  border-radius: 50%;
  background: transparent;
  color: #4f3828;
  font: inherit;
  font-size: 18px;
  line-height: 1;
  cursor: pointer;
}
@keyframes welcomeLegalLineIn {
  to {
    opacity: 1;
    transform: translateY(0);
  }
}
@keyframes welcomeLegalGlyphIn {
  0% {
    opacity: 0;
    filter: blur(2px);
    transform: translateY(.16em);
  }
  72% {
    opacity: 1;
    filter: blur(.25px);
    transform: translateY(0);
  }
  100% {
    opacity: 1;
    filter: blur(0);
    transform: translateY(0);
  }
}
@keyframes welcomeLegalImeIn {
  0% {
    opacity: 0;
    transform: translateY(3px);
  }
  18%,
  68% {
    opacity: 1;
    transform: translateY(0);
  }
  100% {
    opacity: 0;
    transform: translateY(-2px);
  }
}
@keyframes welcomeLegalPinyinType {
  0% {
    width: 0;
    opacity: 1;
  }
  82% {
    width: calc(var(--pinyin-steps) * .86em + 1.12em);
    opacity: 1;
  }
  100% {
    width: calc(var(--pinyin-steps) * .86em + 1.12em);
    opacity: 0;
  }
}
@keyframes welcomeLegalPinyinFrame {
  0% {
    opacity: 0;
    transform: translate(-50%, 2px);
  }
  8%,
  78% {
    opacity: 1;
    transform: translate(-50%, -1px);
  }
  100% {
    opacity: 0;
    transform: translate(-50%, -4px);
  }
}
@keyframes welcomeLegalPinyinLetterType {
  0% {
    max-width: 0;
    opacity: 0;
    transform: translateY(.18em);
  }
  40% {
    opacity: 1;
  }
  100% {
    max-width: .86em;
    opacity: 1;
    transform: translateY(0);
  }
}
@keyframes welcomeLegalMainCaret {
  0%,
  72% {
    opacity: 1;
  }
  86% {
    opacity: .42;
  }
  100% {
    opacity: 0;
  }
}
@keyframes welcomeLegalCaret {
  0%,
  88% {
    opacity: 1;
  }
  100% {
    opacity: 0;
  }
}
@keyframes welcomeLegalPinyinCaret {
  0%,
  88% {
    opacity: 1;
  }
  100% {
    opacity: 0;
  }
}
.setup-page[data-external-theme='dark'] .welcome-cover {
  border-color: rgba(222, 176, 108, .16);
  background:
    radial-gradient(62% 82% at 86% 14%, rgba(214, 128, 54, .14), transparent 60%),
    radial-gradient(54% 86% at 14% 96%, rgba(76, 188, 164, .12), transparent 62%),
    linear-gradient(135deg, rgba(21, 20, 18, .96), rgba(31, 27, 23, .9) 50%, rgba(58, 42, 28, .62));
  box-shadow: 0 30px 86px rgba(0,0,0,.36), inset 0 1px 0 rgba(255,255,255,.08);
}
.setup-page[data-external-theme='dark'] .welcome-cover__grain {
  opacity: .18;
  mix-blend-mode: screen;
}
.setup-page[data-external-theme='dark'] .welcome-cover__topline,
.setup-page[data-external-theme='dark'] .welcome-cover__topline em,
.setup-page[data-external-theme='dark'] .welcome-cover__kicker {
  color: #d9a766;
}
.setup-page[data-external-theme='dark'] .welcome-cover h2,
.setup-page[data-external-theme='dark'] .welcome-cover__ribbon strong,
.setup-page[data-external-theme='dark'] .welcome-cover__object dd {
  color: #fff4e4;
}
.setup-page[data-external-theme='dark'] .welcome-cover__copy p,
.setup-page[data-external-theme='dark'] .welcome-cover__promise span,
.setup-page[data-external-theme='dark'] .welcome-cover__legal,
.setup-page[data-external-theme='dark'] .welcome-cover__legal > p,
.setup-page[data-external-theme='dark'] .welcome-cover__ribbon p,
.setup-page[data-external-theme='dark'] .welcome-cover__terms span,
.setup-page[data-external-theme='dark'] .welcome-cover__consent,
.setup-page[data-external-theme='dark'] .welcome-cover__object dt {
  color: #cdb79b;
}
.setup-page[data-external-theme='dark'] .welcome-cover__promise b,
.setup-page[data-external-theme='dark'] .welcome-cover__legal-eyebrow,
.setup-page[data-external-theme='dark'] .welcome-cover__legal > strong {
  color: #fff4e4;
}
.setup-page[data-external-theme='dark'] .welcome-cover__legal {
  border-color: rgba(255,244,228,.36);
}
.setup-page[data-external-theme='dark'] .welcome-cover__read-legal {
  color: #fff4e4;
  border-color: rgba(255,244,228,.5);
}
.setup-page[data-external-theme='dark'] .welcome-cover__secondary,
.setup-page[data-external-theme='dark'] .welcome-cover__terms span,
.setup-page[data-external-theme='dark'] .welcome-cover__object,
.setup-page[data-external-theme='dark'] .welcome-cover__object div {
  border-color: rgba(222,176,108,.14);
  background: rgba(255,255,255,.045);
  color: #f5d7ab;
}
.setup-page[data-external-theme='dark'] .welcome-cover__consent {
  border-color: rgba(255,244,228,.18);
  color: #fff4e4;
}
.setup-page[data-external-theme='dark'] .welcome-cover__ribbon,
.setup-page[data-external-theme='dark'] .welcome-cover__ribbon article {
  border-color: rgba(222,176,108,.13);
}
.setup-page[data-external-theme='dark'] .welcome-cover__ribbon a {
  color: #f2b66b;
}
.setup-page[data-external-theme='dark'] .welcome-cover__ribbon-action {
  color: #f2b66b;
}
.setup-page[data-external-theme='dark'] .welcome-cover__legal-layer {
  border-color: rgba(255,244,228,.48);
  background: linear-gradient(180deg, rgba(24,22,19,.98), rgba(38,30,23,.95));
  box-shadow: 0 30px 90px rgba(0,0,0,.42);
}
.setup-page[data-external-theme='dark'] .welcome-cover__legal-meta > strong,
.setup-page[data-external-theme='dark'] .welcome-cover__legal-lines p {
  color: #fff4e4;
}
.setup-page[data-external-theme='dark'] .welcome-cover__legal-close {
  color: #d9a766;
}
.setup-page[data-external-theme='dark'] .welcome-cover__legal-ack {
  border-color: rgba(255,244,228,.34);
  background: #fff4e4;
  color: #20150d;
}

.console-card--chat .chat-empty--welcome {
  display: grid;
  place-items: center;
  gap: 8px;
  margin: auto;
  width: min(560px, 100%);
  padding: 26px;
  border-radius: 22px;
  border: 1px solid rgba(120,140,160,.14);
  background:
    radial-gradient(circle at top right, rgba(45,140,255,.16), transparent 42%),
    linear-gradient(135deg, rgba(52,199,154,.12), rgba(255,255,255,.5));
  box-shadow: inset 0 1px 0 rgba(255,255,255,.56);
  text-align: center;
}
.chat-empty__actions {
  display: flex;
  justify-content: center;
  flex-wrap: wrap;
  gap: 7px;
  margin-top: 4px;
}
.chat-empty__actions button {
  min-height: 30px;
  padding: 0 12px;
  border-radius: 999px;
  border: 1px solid rgba(120,140,160,.16);
  background: rgba(255,255,255,.5);
  color: #1f4d7a;
  font: inherit;
  font-size: 12px;
  cursor: pointer;
}
.chat-empty__actions button:hover { border-color: rgba(45,140,255,.26); background: rgba(45,140,255,.08); }
.setup-page[data-external-theme='dark'] .console-card--chat .chat-empty--welcome {
  background: linear-gradient(135deg, rgba(52,199,154,.1), rgba(255,255,255,.04));
  border-color: rgba(202,255,246,.1);
}
.setup-page[data-external-theme='dark'] .chat-empty__actions button {
  background: rgba(255,255,255,.05);
  border-color: rgba(202,255,246,.1);
  color: #b7d3ff;
}
.setup-page[data-external-theme='dark'] .chat-consent-card {
  border-color: rgba(202,255,246,.13);
  background:
    radial-gradient(70% 110% at 12% -18%, rgba(202,255,246,.16), transparent 56%),
    linear-gradient(135deg, rgba(8,24,30,.76), rgba(10,36,48,.54));
  box-shadow: 0 24px 54px rgba(0,0,0,.28), inset 0 1px rgba(202,255,246,.1);
}
.setup-page[data-external-theme='dark'] .chat-consent-card > strong {
  color: #f4fffd;
}
.setup-page[data-external-theme='dark'] .chat-consent-card > p {
  color: #a4bac3;
}
.setup-page[data-external-theme='dark'] .chat-consent-card__rules span {
  border-color: rgba(202,255,246,.1);
  background: rgba(255,255,255,.055);
  color: #cfeee6;
}
.setup-page[data-external-theme='dark'] .chat-consent-card__check {
  border-color: rgba(230,161,58,.22);
  background: rgba(230,161,58,.14);
  color: #ffd18a;
}

.flow-panel__bridge {
  display: grid;
  gap: 9px;
  min-width: 0;
}
.flow-panel__bridge-facts {
  display: grid;
  grid-template-columns: repeat(2, minmax(0, 1fr));
  gap: 6px;
}
.flow-panel__bridge-facts span,
.flow-panel__model,
.flow-panel__play-runner,
.flow-panel__play-grid span,
.flow-panel__play-status,
.flow-panel__stop-map,
.flow-panel__tunable {
  min-width: 0;
  border: 1px solid rgba(120,140,160,.13);
  background: rgba(255,255,255,.34);
  box-shadow: inset 0 1px 0 rgba(255,255,255,.45);
}
.flow-panel__bridge-facts span {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 8px;
  padding: 8px 10px;
  border-radius: 14px;
}
.flow-panel__bridge-facts em,
.flow-panel__play-grid em,
.flow-panel__tunable span {
  color: var(--accent);
  font-size: 10px;
  font-style: normal;
  font-weight: var(--fw-title);
  letter-spacing: .12em;
  text-transform: uppercase;
  white-space: nowrap;
}
.flow-panel__bridge-facts strong {
  min-width: 0;
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
  color: var(--ink);
  font-size: 12px;
}
.flow-panel__bridge-facts[data-tone='ok'] span:first-child {
  border-color: rgba(52,199,154,.24);
  background: rgba(52,199,154,.12);
}
.flow-panel__bridge-facts[data-tone='warn'] span:first-child {
  border-color: rgba(230,161,58,.24);
  background: rgba(230,161,58,.12);
}
.flow-panel__machine-profile {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 6px;
  margin-bottom: 8px;
}
.flow-panel__machine-profile-label {
  font-size: 12px;
  opacity: 0.85;
  white-space: nowrap;
}
.flow-panel__machine-profile-select {
  /* 档位标签较长（含「✓ 推荐（检测到你的电脑）」），留足宽度避免截断 */
  flex: 1 1 240px;
  min-width: 200px;
}
.flow-panel__machine-profile-note {
  flex: 1 1 100%;
  font-size: 12px;
  line-height: 1.5;
  opacity: 0.75;
}

.flow-panel__bridge-actions {
  display: flex;
  flex-wrap: wrap;
  gap: 6px;
}
.flow-panel__bridge-actions :deep(.el-button) {
  flex: 1 1 112px;
  min-height: 30px;
  margin-left: 0 !important;
  white-space: nowrap;
}
.flow-panel__bridge-actions :deep(.flow-panel__bridge-primary) {
  flex-grow: 1.4;
  font-weight: var(--fw-title);
}
.flow-panel__install-progress {
  min-width: 0;
  padding: 7px 9px;
  border: 1px solid rgba(45,140,255,.16);
  border-radius: 11px;
  background: rgba(45,140,255,.07);
}
.flow-panel__install-progress[data-tone='ok'] {
  border-color: rgba(52,199,154,.22);
  background: rgba(52,199,154,.09);
}
.flow-panel__install-progress[data-tone='danger'] {
  border-color: rgba(220,90,96,.24);
  background: rgba(220,90,96,.09);
}
.flow-panel__install-progress-head {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 8px;
  min-width: 0;
}
.flow-panel__install-progress-head strong,
.flow-panel__install-progress-head span {
  overflow: hidden;
  color: var(--ink);
  font-size: 10px;
  line-height: 1.2;
  text-overflow: ellipsis;
  white-space: nowrap;
}
.flow-panel__install-progress-head span {
  flex: 0 0 auto;
  color: var(--muted);
  font-variant-numeric: tabular-nums;
}
.flow-panel__install-track {
  height: 4px;
  margin-top: 5px;
  overflow: hidden;
  border-radius: 999px;
  background: rgba(31,77,122,.12);
}
.flow-panel__install-track i {
  display: block;
  height: 100%;
  min-width: 2px;
  border-radius: inherit;
  background: linear-gradient(90deg, #087b75, #2d8cff);
  transition: width .2s ease;
}
.flow-panel__install-progress[data-tone='danger'] .flow-panel__install-track i {
  background: #c8324b;
}
.flow-panel__install-progress > p {
  margin: 5px 0 0;
  color: var(--muted);
  font-size: 10px;
  line-height: 1.35;
}
.flow-panel__install-detail {
  margin-top: 5px;
  color: var(--muted);
  font-size: 10px;
}
.flow-panel__install-detail summary {
  width: fit-content;
  cursor: pointer;
}
.flow-panel__install-detail pre {
  margin: 5px 0 0;
  color: var(--ink);
  font: 10px/1.4 ui-monospace, SFMono-Regular, Menlo, Consolas, monospace;
  overflow-wrap: anywhere;
  white-space: pre-wrap;
}
.flow-panel__bridge-hint,
.flow-panel__model-actions span {
  margin: 0;
  color: var(--muted);
  font-size: 11px;
  line-height: 1.45;
}
.flow-panel__model {
  display: grid;
  gap: 8px;
  padding: 9px;
  border-radius: 16px;
}
.flow-panel__subhead,
.flow-panel__model-actions {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 8px;
  min-width: 0;
}
.flow-panel__subhead span {
  color: var(--accent);
  font-size: 10px;
  font-weight: var(--fw-title);
  letter-spacing: .14em;
  text-transform: uppercase;
}
.flow-panel__subhead strong {
  color: var(--ink);
  font-size: 12px;
}
.model-summary--panel {
  margin-top: 0;
  padding: 8px;
  border-radius: 14px;
}
.model-form--panel {
  margin-top: 0;
  gap: 6px;
}
.model-candidates--panel {
  max-height: 72px;
  overflow: auto;
}
.flow-panel__model-actions {
  align-items: flex-end;
  flex-wrap: wrap;
}

.flow-panel__play-runner {
  display: grid;
  gap: 8px;
  margin-top: 8px;
  padding: 10px;
  border-radius: 18px;
  background:
    radial-gradient(circle at top right, rgba(255,178,75,.16), transparent 44%),
    linear-gradient(135deg, rgba(52,199,154,.1), rgba(255,255,255,.28));
}
.flow-panel__play-head {
  display: flex;
  justify-content: space-between;
  gap: 10px;
  min-width: 0;
}
.flow-panel__play-head div {
  display: flex;
  flex-direction: column;
  gap: 2px;
  min-width: 0;
}
.flow-panel__play-head span {
  color: var(--accent);
  font-size: 10px;
  font-weight: var(--fw-title);
  letter-spacing: .14em;
  text-transform: uppercase;
}
.flow-panel__play-head strong {
  min-width: 0;
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
  color: var(--ink);
  font-size: 15px;
}
.flow-panel__play-head em {
  color: var(--muted);
  font-size: 11px;
  font-style: normal;
  white-space: nowrap;
  overflow: hidden;
  text-overflow: ellipsis;
}
.flow-panel__play-stop,
.flow-panel__advanced-toggle {
  flex: 0 0 auto;
  min-height: 30px;
  padding: 0 11px;
  border-radius: 999px;
  border: 1px solid rgba(187,58,73,.22);
  background: rgba(187,58,73,.08);
  color: #a23446;
  font: inherit;
  font-size: 12px;
  cursor: pointer;
}
.flow-panel__play-grid {
  display: grid;
  grid-template-columns: repeat(3, minmax(0, 1fr));
  gap: 6px;
}
.flow-panel__play-grid span {
  display: grid;
  gap: 2px;
  padding: 8px;
  border-radius: 14px;
}
.flow-panel__play-grid strong {
  color: var(--ink);
  font-size: 14px;
  font-variant-numeric: tabular-nums;
}
.flow-panel__play-grid small {
  color: var(--muted);
  font-size: 10px;
  white-space: nowrap;
  overflow: hidden;
  text-overflow: ellipsis;
}
.flow-panel__play-meter {
  height: 9px;
  overflow: hidden;
  border-radius: 999px;
  background: rgba(120,140,160,.16);
}
.flow-panel__play-meter span {
  display: block;
  height: 100%;
  border-radius: inherit;
  background: linear-gradient(90deg, #34c79a, #2d8cff);
  transition: width .2s ease;
}
.flow-panel__play-status {
  display: flex;
  justify-content: space-between;
  gap: 8px;
  padding: 7px 9px;
  border-radius: 14px;
  color: #456273;
  font-size: 11px;
}
.flow-panel__play-status strong,
.flow-panel__play-status span {
  min-width: 0;
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}
.flow-panel__play-status[data-tone='warn'] {
  border-color: rgba(230,161,58,.24);
  background: rgba(230,161,58,.12);
  color: #8a5a18;
}
.flow-panel__play-status[data-tone='danger'] {
  border-color: rgba(220,90,96,.24);
  background: rgba(220,90,96,.12);
  color: #9b2a2a;
}
.flow-panel__stop-map {
  display: grid;
  gap: 8px;
  padding: 9px;
  border-radius: 16px;
}
.flow-panel__stop-map-head {
  display: grid;
  grid-template-columns: auto auto minmax(0, 1fr);
  align-items: center;
  gap: 8px;
}
.flow-panel__stop-map-head span {
  color: var(--accent);
  font-size: 10px;
  font-weight: var(--fw-title);
  letter-spacing: .12em;
  text-transform: uppercase;
}
.flow-panel__stop-map-head strong {
  color: var(--ink);
  font-size: 16px;
  font-variant-numeric: tabular-nums;
}
.flow-panel__stop-map-head em {
  min-width: 0;
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
  color: var(--muted);
  font-size: 10px;
  font-style: normal;
}
.flow-panel__tunables,
.flow-panel__advanced-grid {
  display: grid;
  grid-template-columns: repeat(2, minmax(0, 1fr));
  gap: 6px;
}
.flow-panel__advanced-grid {
  grid-template-columns: repeat(3, minmax(0, 1fr));
}
.flow-panel__tunable {
  display: grid;
  gap: 5px;
  padding: 8px;
  border-radius: 14px;
}
.flow-panel__tunable .play-running__sliderrow {
  gap: 7px;
}
.flow-panel__tunable .tunable__num {
  min-width: 64px;
  font-size: 11px;
}
.flow-panel__advanced-toggle {
  width: 100%;
  border-color: rgba(120,140,160,.16);
  background: rgba(255,255,255,.34);
  color: #1f4d7a;
}
.flow-dashboard__copy strong,
.flow-dashboard__copy em,
.flow-dashboard__tile strong,
.flow-dashboard__tile em,
.flow-dashboard__tile-summary {
  white-space: normal;
  overflow: visible;
  text-overflow: clip;
}
.flow-dashboard__battery-item small {
  min-width: 2.4em;
  text-align: center;
}
.flow-dashboard__battery-item em {
  font-size: 10px;
}

.flow-panel[data-panel='stack'] {
  --flow-panel-width: 1120px;
  display: flex;
  align-items: stretch;
  gap: 8px;
  min-height: 0;
  max-height: 272px;
  overflow-x: auto;
  overflow-y: hidden;
  overscroll-behavior-x: contain;
  scroll-snap-type: x proximity;
  scrollbar-width: thin;
}
.flow-panel[data-panel='stack'] .flow-panel__pane {
  flex: 0 0 clamp(226px, 23vw, 258px);
  min-height: 166px;
  max-height: 246px;
  overflow-y: auto;
  overflow-x: hidden;
  scroll-snap-align: start;
  scrollbar-width: thin;
}
.flow-panel[data-panel='stack'] .flow-panel__head strong,
.flow-panel[data-panel='stack'] .flow-panel__head em,
.flow-panel[data-panel='stack'] .flow-panel__status em,
.flow-panel[data-panel='stack'] .flow-panel__calibration-head span,
.flow-panel[data-panel='stack'] .sensor-battery-card__copy em,
.flow-panel[data-panel='stack'] .sensor-rail__tempo em,
.flow-panel[data-panel='stack'] .flow-panel__meter em,
.flow-panel[data-panel='stack'] .flow-panel__command-grid strong,
.flow-panel[data-panel='stack'] .flow-panel__device-card strong,
.flow-panel[data-panel='stack'] .flow-panel__device-card em,
.flow-panel[data-panel='stack'] .flow-panel__device-picker strong,
.flow-panel[data-panel='stack'] .flow-panel__device-picker em,
.flow-panel[data-panel='stack'] .model-summary__main strong,
.flow-panel[data-panel='stack'] .model-summary__main em,
.flow-panel__bridge-facts strong,
.flow-panel__bridge-hint,
.flow-panel__model-actions span,
.flow-panel__play-head strong,
.flow-panel__play-head em,
.flow-panel__play-grid small,
.flow-panel__play-status strong,
.flow-panel__play-status span,
.flow-panel__stop-map-head em {
  white-space: normal;
  overflow-wrap: anywhere;
  text-overflow: clip;
}
.flow-panel[data-panel='stack'] .flow-panel__head {
  grid-template-columns: minmax(0, 1fr);
  gap: 2px;
}
.flow-panel[data-panel='stack'] .flow-panel__battery-grid,
.flow-panel[data-panel='stack'] .flow-panel__meter-grid,
.flow-panel[data-panel='stack'][data-compact='true'] .flow-panel__battery-grid,
.flow-panel[data-panel='stack'][data-compact='true'] .flow-panel__meter-grid {
  grid-template-columns: 1fr;
}
.flow-panel[data-panel='stack'] .flow-panel__pane[data-panel='device'] .flow-panel__device {
  grid-template-columns: 1fr;
  gap: 6px;
}
.flow-panel[data-panel='stack'] .flow-panel__pane[data-panel='device'] .flow-panel__device-picker,
.flow-panel[data-panel='stack'] .flow-panel__pane[data-panel='device'] .flow-panel__device-actions {
  grid-column: auto;
}
.flow-panel[data-panel='stack'][data-compact='true'] .ceiling-drop--panel {
  display: grid;
  grid-template-columns: 1fr;
  gap: 7px;
  padding: 8px;
  border: 1px solid rgba(120,140,160,.13);
  background: rgba(255,255,255,.28);
  box-shadow: inset 0 1px 0 rgba(255,255,255,.42);
}
.flow-panel[data-panel='stack'][data-compact='true'] .ceiling-drop__col {
  flex: 1 1 auto;
}
.flow-panel[data-panel='stack'] .ceiling-drop--panel {
  max-width: 100%;
  overflow-x: hidden;
  overflow-y: visible;
}
.flow-panel[data-panel='stack'] .ceiling-drop__note {
  display: none;
}
.flow-panel[data-panel='stack'] .ceiling-drop__col {
  min-width: 0;
  flex-basis: 100%;
  align-items: stretch;
  flex-direction: column;
  gap: 4px;
}
.flow-panel[data-panel='stack'] .ceiling-drop__label {
  width: auto;
  max-width: 100%;
}
.flow-panel[data-panel='stack'] .ceiling-drop__slider {
  width: 100%;
  min-width: 0;
}
.flow-panel[data-panel='stack'] .ceiling-drop__col--nums {
  display: grid !important;
  grid-template-columns: 1fr;
  gap: 6px;
}
.flow-panel[data-panel='stack'] .ceiling-drop__field {
  width: 100%;
  justify-content: space-between;
  margin-right: 0;
}
.flow-panel[data-panel='stack'] .ceiling-drop__num {
  width: 72px;
}
.flow-panel[data-panel='stack'] .ceiling-drop__reset {
  width: 100%;
  margin-left: 0;
}
.flow-panel[data-panel='stack'][data-compact='true'] .flow-panel__command-list {
  max-height: 116px;
}
.flow-panel[data-panel='stack'] .flow-panel__command-list {
  overflow-x: hidden;
}
.flow-panel[data-panel='stack'] .command-row {
  grid-template-columns: 58px minmax(0, 1fr) 44px;
  grid-template-areas:
    "time action status"
    "source route param";
  gap: 4px 6px;
  padding: 6px;
}
.flow-panel[data-panel='stack'] .command-row__time { grid-area: time; }
.flow-panel[data-panel='stack'] .command-row__source { grid-area: source; min-width: 0; }
.flow-panel[data-panel='stack'] .command-row__route { grid-area: route; justify-self: start; max-width: 100%; overflow: hidden; text-overflow: ellipsis; }
.flow-panel[data-panel='stack'] .command-row__action { grid-area: action; min-width: 0; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
.flow-panel[data-panel='stack'] .command-row__param { grid-area: param; white-space: normal; overflow: visible; text-overflow: clip; font-size: 10px; line-height: 1.25; }
.flow-panel[data-panel='stack'] .command-row__status { grid-area: status; padding-inline: 4px; }
.flow-panel[data-panel='stack'][data-count='1'] {
  --flow-panel-width: 1120px;
}
.welcome-cover__consent {
  display: flex;
  align-items: flex-start;
  padding: 8px 0 0;
}
.welcome-cover__consent:has(input:disabled) {
  opacity: .56;
}
.welcome-cover__consent input,
.chat-consent-card__check input {
  flex: 0 0 auto;
  width: 16px;
  height: 16px;
  margin-top: 2px;
  accent-color: #8b4f24;
}
.welcome-cover__primary:disabled,
.welcome-cover__secondary:disabled,
.chat-empty__actions button:disabled {
  opacity: .46;
  cursor: not-allowed;
  transform: none;
  filter: grayscale(.2);
}
.chat-consent-card {
  display: grid;
  gap: 12px;
  width: min(720px, 100%);
  margin: auto;
  padding: clamp(18px, 3vw, 28px);
  border: 1px solid rgba(255,255,255,.68);
  border-radius: 28px;
  background:
    radial-gradient(70% 110% at 12% -18%, rgba(255,255,255,.82), transparent 56%),
    radial-gradient(80% 90% at 100% 100%, rgba(45,140,255,.12), transparent 68%),
    linear-gradient(135deg, rgba(255,255,255,.62), rgba(236,248,247,.42));
  box-shadow:
    0 24px 54px rgba(45,69,84,.14),
    inset 0 1px rgba(255,255,255,.78),
    inset 0 -1px rgba(64,98,108,.08);
  backdrop-filter: blur(22px) saturate(1.38);
  -webkit-backdrop-filter: blur(22px) saturate(1.38);
}
.chat-consent-card > span {
  color: var(--accent);
  font-size: 11px;
  font-weight: var(--fw-title);
  letter-spacing: .16em;
  text-transform: uppercase;
}
.chat-consent-card > strong {
  color: var(--ink);
  font-size: clamp(20px, 2.8vw, 32px);
  line-height: 1.1;
  letter-spacing: -.03em;
}
.chat-consent-card > p {
  margin: 0;
  color: var(--muted);
  font-size: 14px;
  line-height: 1.75;
}
.chat-consent-card__rules {
  display: grid;
  grid-template-columns: repeat(4, minmax(0, 1fr));
  gap: 7px;
}
.chat-consent-card__rules span {
  display: flex;
  align-items: center;
  justify-content: center;
  min-height: 34px;
  padding: 7px 9px;
  border: 1px solid rgba(120,140,160,.13);
  border-radius: 999px;
  background: rgba(255,255,255,.42);
  color: #456273;
  font-size: 11px;
  font-weight: 750;
  text-align: center;
  white-space: nowrap;
}
.chat-consent-card__check {
  display: flex;
  align-items: flex-start;
  gap: 9px;
  padding: 10px 12px;
  border: 1px solid rgba(230,161,58,.2);
  border-radius: 16px;
  background: rgba(230,161,58,.1);
  color: #7a521d;
  font-size: 13px;
  line-height: 1.45;
}
.flow-dashboard,
.flow-panel,
.flow-dashboard button,
.flow-panel button,
.flow-panel :deep(.el-button),
.flow-panel :deep(.el-select__selected-item) {
  writing-mode: horizontal-tb;
  word-break: keep-all;
}
.flow-dashboard button,
.flow-panel button,
.flow-panel :deep(.el-button) {
  white-space: nowrap;
}
.flow-panel__close {
  grid-area: close;
  justify-self: end;
  align-self: start;
  display: inline-grid;
  place-items: center;
  padding: 0;
  border: 1px solid rgba(120,140,160,.14);
  border-radius: 999px;
  background:
    linear-gradient(180deg, rgba(255,255,255,.54), rgba(255,255,255,.24)),
    rgba(255,255,255,.28);
  color: #607782;
  font: inherit;
  line-height: 1;
  cursor: pointer;
  box-shadow: inset 0 1px rgba(255,255,255,.58);
}
.flow-panel__close:hover {
  border-color: rgba(220,90,96,.24);
  background: rgba(220,90,96,.1);
  color: #9b2a2a;
}
.flow-panel[data-panel='stack'],
.flow-panel[data-panel='stack'][data-compact='true'],
.flow-panel[data-panel='stack'][data-count='1'] {
  --flow-panel-width: 100%;
  width: min(100%, calc(100vw - 32px));
  margin: -10px auto var(--s-3);
  align-items: stretch;
  border-color: rgba(255,255,255,.34);
  background:
    radial-gradient(78% 170% at 14% -62%, rgba(255,255,255,.4), rgba(255,255,255,.08) 46%, transparent 72%),
    rgba(255,255,255,.075);
  box-shadow:
    0 12px 34px rgba(45,69,84,.08),
    inset 0 1px rgba(255,255,255,.4),
    inset 0 0 0 1px rgba(255,255,255,.14);
  backdrop-filter: blur(12px) saturate(1.22);
  -webkit-backdrop-filter: blur(12px) saturate(1.22);
  scrollbar-width: thin;
}
.flow-panel[data-panel='stack']::before {
  opacity: .24;
}
.flow-panel[data-panel='stack']::after {
  box-shadow:
    inset 0 0 0 1px rgba(255,255,255,.26),
    inset 0 10px 16px rgba(255,255,255,.1),
    inset 0 -14px 20px rgba(28,71,86,.035);
}
.setup-page.webgl-cockpit-glass-active .flow-panel[data-panel='stack'] {
  border-color: rgba(255,255,255,.38);
  background:
    linear-gradient(118deg, rgba(255,255,255,.12), rgba(255,255,255,.045) 52%, rgba(202,243,236,.08)),
    rgba(255,255,255,.055);
  box-shadow:
    0 14px 36px rgba(42,64,76,.1),
    inset 0 1px rgba(255,255,255,.48),
    inset 0 -14px 22px rgba(38,78,96,.035),
    inset 0 0 0 1px rgba(255,255,255,.12);
}
.flow-panel[data-panel='stack'] .flow-panel__pane,
.flow-panel[data-panel='stack'][data-compact='true'] .flow-panel__pane {
  flex: 0 0 clamp(214px, 22vw, 232px);
  min-height: 204px !important;
  max-height: 214px;
  padding: 8px;
  border-radius: 18px;
  border-color: rgba(255,255,255,.48);
  background:
    radial-gradient(92% 150% at 18% -30%, rgba(255,255,255,.78), rgba(255,255,255,.18) 48%, transparent 72%),
    linear-gradient(180deg, rgba(255,255,255,.34), rgba(255,255,255,.13)),
    rgba(255,255,255,.18);
  box-shadow:
    0 8px 20px rgba(45,69,84,.08),
    inset 0 1px rgba(255,255,255,.7),
    inset 0 -1px rgba(60,96,108,.07),
    inset 0 0 0 1px rgba(255,255,255,.16);
  backdrop-filter: blur(14px) saturate(1.34) contrast(1.02);
  -webkit-backdrop-filter: blur(14px) saturate(1.34) contrast(1.02);
}
.flow-panel[data-panel='stack'] .flow-panel__head,
.flow-panel[data-panel='stack'][data-compact='true'] .flow-panel__head {
  display: grid;
  grid-template-areas:
    "label close"
    "title close"
    "meta close";
  align-items: start;
  gap: 1px 6px;
  margin-bottom: 6px;
}
.flow-panel[data-panel='stack'] .flow-panel__head span { grid-area: label; }
.flow-panel[data-panel='stack'] .flow-panel__head strong { grid-area: title; }
.flow-panel[data-panel='stack'] .flow-panel__head em { grid-area: meta; }
.flow-panel[data-panel='stack'] .flow-panel__head span,
.flow-panel[data-panel='stack'] .flow-panel__head strong,
.flow-panel[data-panel='stack'] .flow-panel__head em {
  overflow-wrap: normal;
}
.flow-panel[data-panel='stack'] .flow-panel__device-card,
.flow-panel[data-panel='stack'] .flow-panel__device-picker,
.flow-panel[data-panel='stack'] .flow-panel__device-actions,
.flow-panel[data-panel='stack'] .flow-panel__device-empty,
.flow-panel[data-panel='stack'] .flow-panel__meter,
.flow-panel[data-panel='stack'] .flow-panel__status,
.flow-panel[data-panel='stack'] .flow-panel__calibration,
.flow-panel[data-panel='stack'] .flow-panel__command-grid,
.flow-panel[data-panel='stack'] .flow-panel__empty,
.flow-panel[data-panel='stack'] .flow-panel__bridge-facts span,
.flow-panel[data-panel='stack'] .flow-panel__model,
.flow-panel[data-panel='stack'] .flow-panel__play-runner,
.flow-panel[data-panel='stack'] .flow-panel__play-grid span,
.flow-panel[data-panel='stack'] .flow-panel__play-status,
.flow-panel[data-panel='stack'] .flow-panel__stop-map,
.flow-panel[data-panel='stack'] .flow-panel__tunable,
.flow-panel[data-panel='stack'] .sensor-battery-card--panel,
.flow-panel[data-panel='stack'] .sensor-rail__tempo--panel,
.flow-panel[data-panel='stack'] .sensor-scale {
  border-color: rgba(255,255,255,.34);
  background:
    linear-gradient(180deg, rgba(255,255,255,.36), rgba(255,255,255,.16)),
    rgba(255,255,255,.18);
  box-shadow:
    inset 0 1px rgba(255,255,255,.58),
    inset 0 -1px rgba(60,96,108,.06);
  backdrop-filter: blur(8px) saturate(1.18);
  -webkit-backdrop-filter: blur(8px) saturate(1.18);
}
.flow-panel[data-panel='stack'] .flow-panel__battery-grid,
.flow-panel[data-panel='stack'] .flow-panel__meter-grid {
  gap: 5px;
}
.flow-panel[data-panel='stack'] .sensor-battery-card--panel,
.flow-panel[data-panel='stack'][data-compact='true'] .sensor-battery-card--panel {
  padding: 7px;
}
.flow-panel[data-panel='stack'] .flow-panel__bridge-actions :deep(.el-button),
.flow-panel[data-panel='stack'] .flow-panel__model-actions :deep(.el-button),
.flow-panel[data-panel='stack'] .flow-panel__device-actions :deep(.el-button),
.flow-panel[data-panel='stack'] .flow-panel__play-stop,
.flow-panel[data-panel='stack'] .flow-panel__advanced-toggle,
.flow-panel[data-panel='stack'] .sensor-scale__preset--panel,
.flow-panel[data-panel='stack'] .ceiling-drop__reset,
.flow-panel[data-panel='stack'] .ceiling-rail__save {
  min-width: 0;
  line-height: 1;
}
.flow-panel[data-panel='stack'] .flow-panel__bridge-actions {
  display: grid;
  grid-template-columns: repeat(2, minmax(0, 1fr));
}
.flow-panel[data-panel='stack'] .flow-panel__bridge-hint,
.flow-panel[data-panel='stack'] .flow-panel__model-actions span,
.flow-panel[data-panel='stack'] .flow-panel__device-card em,
.flow-panel[data-panel='stack'] .flow-panel__device-picker em,
.flow-panel[data-panel='stack'] .flow-panel__status em,
.flow-panel[data-panel='stack'] .sensor-battery-card__copy em {
  white-space: nowrap;
  overflow: hidden;
  text-overflow: ellipsis;
  overflow-wrap: normal;
}
.flow-panel[data-panel='stack'] .flow-panel__pane[data-panel='bridge'],
.flow-panel[data-panel='stack'] .flow-panel__pane[data-panel='output'],
.flow-panel[data-panel='stack'] .flow-panel__pane[data-panel='sensor'],
.flow-panel[data-panel='stack'] .flow-panel__pane[data-panel='safety'],
.flow-panel[data-panel='stack'] .flow-panel__pane[data-panel='commands'],
.flow-panel[data-panel='stack'] .flow-panel__pane[data-panel='device'] {
  scrollbar-gutter: stable;
}
.flow-panel[data-panel='stack'] .sensor-scale__quick--panel,
.flow-panel[data-panel='stack'][data-compact='true'] .sensor-scale__quick--panel,
.flow-panel__pane[data-panel='sensor'] .sensor-scale__quick--panel {
  display: grid;
  grid-template-columns: repeat(2, minmax(56px, 1fr));
  gap: 5px;
}
.flow-panel[data-panel='stack'] .sensor-scale__preset--panel,
.flow-panel[data-panel='stack'][data-compact='true'] .sensor-scale__preset--panel,
.flow-panel__pane[data-panel='sensor'] .sensor-scale__preset--panel {
  min-width: 56px;
  min-height: 26px;
  padding: 0 8px;
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}
.setup-page[data-external-theme='dark'] .flow-panel__bridge-facts span,
.setup-page[data-external-theme='dark'] .flow-panel__model,
.setup-page[data-external-theme='dark'] .flow-panel__play-runner,
.setup-page[data-external-theme='dark'] .flow-panel__play-grid span,
.setup-page[data-external-theme='dark'] .flow-panel__play-status,
.setup-page[data-external-theme='dark'] .flow-panel__stop-map,
.setup-page[data-external-theme='dark'] .flow-panel__tunable,
.setup-page[data-external-theme='dark'] .flow-panel__advanced-toggle {
  background: rgba(255,255,255,.04);
  border-color: rgba(202,255,246,.09);
  box-shadow: inset 0 1px 0 rgba(202,255,246,.055);
}
.setup-page[data-external-theme='dark'] .flow-panel__play-head strong,
.setup-page[data-external-theme='dark'] .flow-panel__play-grid strong,
.setup-page[data-external-theme='dark'] .flow-panel__stop-map-head strong,
.setup-page[data-external-theme='dark'] .flow-panel__subhead strong,
.setup-page[data-external-theme='dark'] .flow-panel__bridge-facts strong {
  color: #f4fffd;
}
.setup-page[data-external-theme='dark'] .flow-panel__bridge-hint,
.setup-page[data-external-theme='dark'] .flow-panel__model-actions span,
.setup-page[data-external-theme='dark'] .flow-panel__play-head em,
.setup-page[data-external-theme='dark'] .flow-panel__play-grid small,
.setup-page[data-external-theme='dark'] .flow-panel__stop-map-head em {
  color: #a4bac3;
}
@media (max-width: 900px) {
  .welcome-cover {
    height: 100%;
    min-height: 0;
    max-height: 100%;
    padding: clamp(10px, 2vw, 16px);
  }
  .welcome-cover__stage {
    grid-template-columns: minmax(0, 1fr) minmax(138px, .28fr);
    gap: clamp(10px, 2vw, 16px);
  }
  .welcome-cover__ribbon {
    grid-template-columns: repeat(4, minmax(0, 1fr));
    border-top: 1px solid rgba(112,75,40,.18);
  }
  .welcome-cover__promise {
    grid-template-columns: repeat(3, minmax(0, 1fr));
  }
  .welcome-cover__object {
    border-radius: 999px 999px 24px 24px;
  }
  .welcome-cover__ribbon article {
    border-right: 1px solid rgba(112,75,40,.12);
    border-bottom: 0;
    padding-inline: 8px;
  }
  .welcome-cover__ribbon article:last-child {
    border-right: 0;
  }
  .flow-panel[data-panel='stack'] .flow-panel__pane {
    max-height: 232px;
  }
}
@media (max-width: 640px) {
  .setup-page--welcome {
    min-height: calc(100dvh - 52px - var(--welcome-vpad) * 2);
  }
  .welcome-cover__object {
    display: grid;
    align-items: center;
    justify-content: stretch;
    border-radius: 22px;
    padding: 8px;
  }
  .welcome-cover__seal {
    margin: 0;
    box-shadow: inset 0 0 0 8px rgba(255,246,230,.42), 0 10px 18px rgba(92,54,22,.1);
  }
  .welcome-cover__object dl {
    min-width: 0;
  }
  .welcome-cover__ribbon article:nth-child(2n) {
    border-right: 0;
  }
  .welcome-cover__promise {
    grid-template-columns: 1fr;
    gap: 2px;
  }
  .welcome-cover__promise span {
    padding-block: 3px;
  }
  .welcome-cover__copy > p {
    line-height: 1.42;
  }
  .welcome-cover__legal > p {
    font-size: clamp(9px, 1.45svh, 11px);
    line-height: 1.3;
  }
  .welcome-cover__legal-meta > strong {
    font-size: clamp(8px, 2.6vw, 10px);
  }
  .welcome-cover__legal-lines p {
    font-size: 11px;
    line-height: 1.62;
  }
  .welcome-cover__actions {
    flex-wrap: nowrap;
  }
  .welcome-cover__primary,
  .welcome-cover__secondary {
    flex: 1 1 0;
    min-width: 0;
    padding-inline: 8px;
    white-space: nowrap;
  }
}
@media (max-width: 420px) {
  .welcome-cover__copy > p,
  .welcome-cover__promise {
    display: none;
  }
  .welcome-cover__ribbon p,
  .welcome-cover__ribbon a {
    -webkit-line-clamp: 1;
  }
}
@media (max-width: 900px) {
  .flow-panel__bridge-facts,
  .flow-panel__play-grid,
  .flow-panel__tunables,
  .flow-panel__advanced-grid {
    grid-template-columns: 1fr;
  }
}
@media (max-height: 760px) and (min-width: 901px) {
  .setup-page--welcome {
    padding: 0;
  }
  .welcome-cover {
    height: 100%;
    max-height: 100%;
  }
  .welcome-cover__stage {
    grid-template-columns: minmax(0, 1fr) minmax(168px, .24fr);
    align-items: stretch;
  }
  .welcome-cover__kicker {
    margin-bottom: 8px;
  }
  .welcome-cover__copy p {
    margin-top: 8px;
    line-height: 1.45;
  }
  .welcome-cover__legal > p {
    line-height: 1.32;
  }
  .welcome-cover__object {
    align-self: center;
  }
  .welcome-cover__seal {
    width: 96px;
    margin-bottom: 8px;
    box-shadow: inset 0 0 0 10px rgba(255,246,230,.42), 0 12px 24px rgba(92,54,22,.12);
  }
  .welcome-cover__ribbon article {
    padding-top: 8px;
  }
  .welcome-cover__ribbon p,
  .welcome-cover__ribbon a {
    line-height: 1.35;
  }
}
@media (max-width: 560px) {
  .welcome-cover {
    border-radius: 22px;
    padding: 18px;
  }
  .welcome-cover__topline {
    align-items: flex-start;
    flex-direction: column;
    letter-spacing: .18em;
  }
  .welcome-cover h2 {
    font-size: clamp(36px, 12vw, 54px);
  }
  .welcome-cover__actions {
    align-items: stretch;
    flex-direction: column;
  }
  .welcome-cover__primary,
  .welcome-cover__secondary {
    width: 100%;
  }
  .flow-panel__play-head,
  .flow-panel__model-actions,
  .flow-panel__subhead {
    align-items: stretch;
    flex-direction: column;
  }
}

/* Final compact pass: keep the welcome cover and floating cockpit premium, readable, and small enough to never hide the next action. */
.welcome-cover__topline {
  font-size: clamp(8.5px, 1.1svh, 10px);
}
.welcome-cover__kicker {
  font-size: clamp(9px, 1.25svh, 11px);
}
.welcome-cover__promise span {
  font-size: clamp(8.5px, 1.18svh, 10px);
}
.welcome-cover__legal > strong {
  color: rgba(36, 24, 14, .86);
  font-size: clamp(10.5px, 1.35svh, 12px);
}
.welcome-cover__legal > p {
  margin-top: 2px;
  color: rgba(63, 48, 33, .78);
  font-size: clamp(9px, 1.18svh, 10.5px);
  line-height: 1.42;
}
.welcome-cover__consent {
  gap: 7px;
  border-top-color: rgba(32, 21, 12, .12);
  line-height: 1.34;
}
.welcome-cover__consent input {
  width: 14px;
  height: 14px;
}
.welcome-cover__actions {
  gap: 6px;
}
.welcome-cover__primary,
.welcome-cover__secondary {
  min-height: clamp(26px, 3.9svh, 31px);
  padding-inline: clamp(9px, 1vw, 13px);
  font-size: clamp(9.8px, 1.32svh, 11.2px);
}
.welcome-cover__seal {
  margin-bottom: clamp(6px, 1.1svh, 10px);
}
@media (max-height: 720px) and (min-width: 760px) {
  .welcome-cover h2 {
    font-size: clamp(22px, min(2.75vw, 4.8svh), 34px);
  }
  .welcome-cover__copy > p {
    line-height: 1.46;
  }
  .welcome-cover__object {
    justify-content: center;
  }
  .welcome-cover__ribbon {
    max-height: clamp(46px, 9.5svh, 62px);
  }
}

@media (max-width: 640px) {
  .welcome-cover {
    padding: 10px;
  }
  .welcome-cover__stage {
    grid-template-columns: 1fr;
    gap: 7px;
  }
  .welcome-cover__object {
    grid-template-columns: auto minmax(0, 1fr);
  }
  .welcome-cover__seal {
    width: min(62px, 12svh);
  }
  .welcome-cover__ribbon {
    max-height: 82px;
  }
  .welcome-cover__legal-layer {
    inset: 14px 10px;
    padding: 16px;
  }
}

/* Brand pass v2: quiet welcome, strict cockpit geometry, no duplicate empty card. */
.welcome-cover {
  grid-template-rows: auto minmax(0, 1fr) auto;
}
.welcome-cover__topline {
  padding-bottom: clamp(10px, 1.6svh, 18px);
}
.welcome-cover h2 {
  line-height: 1.06;
}
.welcome-cover__ribbon article {
  border-right: 0;
}
.welcome-cover__legal-ack:disabled,
.chat-empty__actions button:disabled {
  opacity: .45;
  cursor: wait;
}
.chat-consent-card__check:has(input:disabled) {
  opacity: .62;
}
.console-card--chat .chat-thread:empty {
  min-height: clamp(180px, 28svh, 320px);
}
.console-card--chat .chat-empty--welcome,
.console-card--chat .chat-empty--bare {
  display: none !important;
}

.flow-dashboard {
  min-height: clamp(58px, 8.4svh, 76px);
  margin-bottom: 8px;
  scrollbar-width: none;
}
.flow-dashboard::-webkit-scrollbar {
  display: none;
}
.flow-dashboard__now,
.flow-dashboard__tile {
  border-radius: 14px;
  padding: 5px 6px;
}
.flow-dashboard__copy strong {
  font-size: 11px;
  letter-spacing: .05em;
}
.flow-dashboard__copy em,
.flow-dashboard__tile em,
.flow-dashboard__battery-item em,
.flow-dashboard__tile-summary {
  font-size: 9px !important;
}
.flow-dashboard__tile span,
.flow-dashboard__battery-item small {
  font-size: 8.5px;
  letter-spacing: .08em;
}
.flow-dashboard__tile strong {
  font-size: 10.5px;
}
.flow-dashboard__actions {
  gap: 4px;
}
.flow-dashboard__ghost,
.flow-dashboard__stop {
  min-height: 24px;
  padding: 0 6px;
  font-size: 9.5px;
}

.play-strip {
  grid-template-columns: auto minmax(150px, .88fr) auto minmax(260px, 1.35fr);
  gap: 6px;
  min-height: 44px;
  padding: 6px;
  border-radius: 16px;
}
.play-strip__label,
.play-strip__sensor-label {
  font-size: 9px;
  letter-spacing: .1em;
}
.play-strip__select :deep(.el-select__wrapper),
.play-strip__sensor-tools .sensor-strip__select :deep(.el-select__wrapper) {
  min-height: 28px;
  border-radius: 10px;
}
.play-strip :deep(.el-button),
.play-strip__sensor-tools .sensor-strip__button,
.play-strip__autopilot-status {
  min-height: 24px;
  padding: 0 7px;
  font-size: 9.5px;
  border-radius: 999px;
}
.play-strip__sensor-tools {
  gap: 4px;
  min-height: 32px;
  padding: 4px;
  border-radius: 12px;
  overflow: hidden;
}
.play-strip__sensor-preset {
  gap: 4px;
}

.flow-panel[data-panel='stack'],
.flow-panel[data-panel='stack'][data-compact='true'],
.flow-panel[data-panel='stack'][data-count='1'] {
  top: clamp(64px, 9svh, 82px) !important;
  max-width: min(100%, calc(100vw - var(--sidebar-width, 0px) - 28px));
  max-height: clamp(150px, 24svh, 220px);
  padding: 4px;
  gap: 4px;
  border-radius: 20px;
  scroll-snap-type: x proximity;
}
.flow-panel[data-panel='stack'] .flow-panel__pane,
.flow-panel[data-panel='stack'][data-compact='true'] .flow-panel__pane,
.flow-panel[data-panel='stack'][data-count='1'] .flow-panel__pane {
  flex: 0 0 clamp(210px, 18vw, 246px);
  min-height: clamp(136px, 21svh, 196px) !important;
  max-height: clamp(136px, 21svh, 196px);
  padding: 6px;
  border-radius: 16px;
  scrollbar-width: thin;
}
.flow-panel[data-panel='stack'] .flow-panel__head,
.flow-panel[data-panel='stack'][data-compact='true'] .flow-panel__head {
  top: -6px;
  min-height: 32px;
  margin: 0 0 4px;
  grid-template-columns: minmax(0, 1fr) 20px;
}
.flow-panel__close {
  width: 20px;
  height: 20px;
  min-width: 20px;
  min-height: 20px;
  font-size: 13px;
}
.flow-panel[data-panel='stack'] .flow-panel__head span {
  font-size: 8px;
}
.flow-panel[data-panel='stack'] .flow-panel__head strong {
  font-size: 10.5px;
}
.flow-panel[data-panel='stack'] .flow-panel__head em {
  font-size: 8.5px;
}
.flow-panel[data-panel='stack'] .flow-panel__device-card,
.flow-panel[data-panel='stack'] .flow-panel__device-picker,
.flow-panel[data-panel='stack'] .flow-panel__device-actions,
.flow-panel[data-panel='stack'] .flow-panel__device-empty,
.flow-panel[data-panel='stack'] .flow-panel__meter,
.flow-panel[data-panel='stack'] .flow-panel__status,
.flow-panel[data-panel='stack'] .flow-panel__calibration,
.flow-panel[data-panel='stack'] .flow-panel__command-grid,
.flow-panel[data-panel='stack'] .flow-panel__empty,
.flow-panel[data-panel='stack'] .flow-panel__bridge-facts span,
.flow-panel[data-panel='stack'] .flow-panel__model,
.flow-panel[data-panel='stack'] .flow-panel__play-runner,
.flow-panel[data-panel='stack'] .flow-panel__play-grid span,
.flow-panel[data-panel='stack'] .flow-panel__play-status,
.flow-panel[data-panel='stack'] .flow-panel__stop-map,
.flow-panel[data-panel='stack'] .flow-panel__tunable,
.flow-panel[data-panel='stack'] .sensor-battery-card--panel,
.flow-panel[data-panel='stack'] .sensor-rail__tempo--panel,
.flow-panel[data-panel='stack'] .sensor-scale {
  padding: 4px 5px;
  border-radius: 11px;
}
.flow-panel[data-panel='stack'] .flow-panel__bridge-facts,
.flow-panel[data-panel='stack'] .flow-panel__play-grid,
.flow-panel[data-panel='stack'] .flow-panel__tunables,
.flow-panel[data-panel='stack'] .flow-panel__advanced-grid {
  grid-template-columns: 1fr 1fr;
  gap: 4px;
}
.flow-panel[data-panel='stack'] .flow-panel__bridge-hint,
.flow-panel[data-panel='stack'] .flow-panel__model-actions span {
  display: none;
}
.flow-panel[data-panel='stack'] .flow-panel__bridge-actions :deep(.el-button),
.flow-panel[data-panel='stack'] .flow-panel__model-actions :deep(.el-button),
.flow-panel[data-panel='stack'] .flow-panel__device-actions :deep(.el-button),
.flow-panel[data-panel='stack'] .flow-panel__play-stop,
.flow-panel[data-panel='stack'] .flow-panel__advanced-toggle,
.flow-panel[data-panel='stack'] .sensor-scale__preset--panel,
.flow-panel[data-panel='stack'] .ceiling-drop__reset,
.flow-panel[data-panel='stack'] .ceiling-rail__save {
  min-height: 21px;
  padding-inline: 5px;
  font-size: 9px;
}
.flow-panel[data-panel='stack'] .sensor-battery-card--panel,
.flow-panel[data-panel='stack'][data-compact='true'] .sensor-battery-card--panel {
  grid-template-columns: 40px minmax(0, 1fr);
  min-height: 58px;
  gap: 5px;
}
.flow-panel[data-panel='stack'] .sensor-battery-card__gauge,
.flow-panel[data-panel='stack'][data-compact='true'] .sensor-battery-card__gauge {
  width: 38px;
  height: 50px;
}
.flow-panel[data-panel='stack'] .sensor-battery-card__shell,
.flow-panel[data-panel='stack'][data-compact='true'] .sensor-battery-card__shell {
  width: 28px;
  height: 43px;
}
.flow-panel[data-panel='stack'] .sensor-battery-card__copy strong {
  font-size: 13px;
}
.flow-panel[data-panel='stack'] .flow-panel__command-list {
  max-height: 74px;
}

@media (max-width: 900px), (max-height: 720px) {
  .welcome-cover {
    gap: clamp(10px, 1.6svh, 18px);
    padding: clamp(14px, 2.6svh, 24px) clamp(16px, 3.6vw, 34px);
  }
  .welcome-cover__stage {
    gap: clamp(18px, 4vw, 46px);
  }
  .welcome-cover__kicker {
    margin-bottom: clamp(8px, 1.5svh, 14px);
  }
  .welcome-cover__copy > p,
  .welcome-cover__promise,
  .welcome-cover__legal {
    margin-top: clamp(8px, 1.4svh, 14px);
  }
  .welcome-cover__ribbon {
    min-height: clamp(62px, 10svh, 84px);
    gap: 8px;
  }
  .flow-dashboard {
    grid-template-columns: minmax(150px, 1fr) repeat(3, minmax(122px, .72fr)) minmax(92px, auto);
  }
  .flow-panel[data-panel='stack'] .flow-panel__pane,
  .flow-panel[data-panel='stack'][data-compact='true'] .flow-panel__pane {
    flex-basis: clamp(204px, 32vw, 232px);
  }
}

@media (max-width: 640px) {
  .welcome-cover__ribbon {
    grid-template-columns: repeat(2, minmax(0, 1fr));
  }
  .flow-dashboard {
    grid-template-columns: minmax(150px, .9fr) repeat(2, minmax(124px, .75fr)) minmax(92px, auto);
  }
  .flow-dashboard__tile:nth-of-type(3) {
    display: none;
  }
  .play-strip {
    grid-template-columns: auto minmax(0, 1fr) auto;
  }
  .play-strip__sensor-tools {
    grid-column: 1 / -1;
  }
}

/* Welcome atelier pass: Hermes-inspired editorial calm without turning the four entries into a thin step line. */
.welcome-cover {
  gap: clamp(16px, 3svh, 38px);
  padding: clamp(24px, 4.8svh, 58px) clamp(30px, 6.2vw, 92px);
  background:
    radial-gradient(42% 66% at 84% 24%, rgba(214, 142, 72, .16), transparent 66%),
    radial-gradient(30% 46% at 18% 86%, rgba(246, 213, 164, .14), transparent 66%),
    linear-gradient(116deg, rgba(255, 253, 248, .985), rgba(250, 242, 230, .95) 54%, rgba(236, 218, 194, .84));
}
.welcome-cover__copy {
  justify-content: center;
}
.welcome-cover__kicker {
  margin-bottom: clamp(16px, 3svh, 32px);
}
.welcome-cover h2 {
  max-width: 780px;
  font-size: clamp(34px, min(3.55vw, 6.2svh), 50px);
  letter-spacing: -.05em;
}
.welcome-cover__copy > p {
  max-width: 640px;
  margin-top: clamp(18px, 3svh, 30px);
  color: rgba(73, 53, 35, .72);
  font-size: clamp(11px, min(.9vw, 1.55svh), 13px);
  line-height: 1.82;
}
.welcome-cover__promise {
  max-width: 640px;
  margin-top: clamp(18px, 3svh, 30px);
  gap: clamp(10px, 1.4vw, 18px);
}
.welcome-cover__promise span {
  padding-block: clamp(7px, 1.15svh, 10px);
  border-top-color: rgba(95,59,24,.16);
  color: rgba(74, 54, 36, .76);
}
.welcome-cover__legal {
  padding-top: clamp(10px, 1.5svh, 14px);
  border-top-color: rgba(95,59,24,.13);
}
.welcome-cover__ribbon article::after {
  aspect-ratio: 1;
}
.setup-page[data-external-theme='dark'] .welcome-cover__ribbon article::after {
  border-color: rgba(222,176,108,.16);
  background: rgba(255,255,255,.04);
}

@media (max-height: 760px) and (min-width: 901px) {
  .welcome-cover {
    gap: clamp(12px, 2svh, 20px);
    padding: clamp(18px, 3svh, 28px) clamp(24px, 4vw, 56px);
  }
  .welcome-cover h2 {
    font-size: clamp(30px, min(3.25vw, 5.4svh), 42px);
  }
  .welcome-cover__copy > p,
  .welcome-cover__promise,
  .welcome-cover__legal {
    margin-top: clamp(10px, 1.8svh, 16px);
  }
  .welcome-cover__ribbon {
    min-height: clamp(86px, 15svh, 112px);
  }
  .welcome-cover__ribbon article {
    padding: clamp(10px, 1.5svh, 14px) clamp(10px, 1.2vw, 14px);
  }
}

@media (max-width: 700px) {
  .welcome-cover__ribbon {
    grid-template-columns: repeat(2, minmax(0, 1fr));
    min-height: auto;
  }
  .welcome-cover__ribbon article {
    min-height: 92px;
  }
}

/* Legal gate final pass: the first screen shows one folded line only; actions appear after the full read gate. */
.welcome-cover__legal {
  display: grid;
  gap: clamp(8px, 1.2svh, 12px);
  max-width: 640px;
  margin-top: clamp(18px, 3svh, 30px);
  padding: 0;
  border-top: 0;
  color: rgba(63, 48, 33, .74);
}
.welcome-cover__legal-teaser {
  appearance: none;
  justify-self: start;
  max-width: 100%;
  padding: 0;
  border: 0;
  border-radius: 0;
  background: transparent;
  color: rgba(92, 69, 45, .56);
  font: inherit;
  font-size: clamp(10px, min(.82vw, 1.35svh), 11.8px);
  font-weight: 520;
  line-height: 1.45;
  letter-spacing: .08em;
  text-align: left;
  text-decoration: underline;
  text-decoration-color: rgba(92, 69, 45, .22);
  text-underline-offset: .34em;
  cursor: pointer;
  transition: color .18s ease, text-decoration-color .18s ease, opacity .18s ease;
}
.welcome-cover__legal-teaser:hover,
.welcome-cover__legal-teaser:focus-visible {
  color: rgba(117, 73, 34, .82);
  text-decoration-color: rgba(117, 73, 34, .54);
  outline: none;
}
.welcome-cover__legal-confirm {
  display: grid;
  gap: clamp(8px, 1.25svh, 12px);
  max-width: 620px;
  animation: welcomeLegalConfirmIn .36s ease both;
}
.welcome-cover__legal[data-legal-read='true'] {
  margin-top: clamp(16px, 2.6svh, 26px);
}
.welcome-cover__consent {
  max-width: 620px;
  margin-top: 0;
  padding-top: clamp(8px, 1.2svh, 12px);
  border-top: 1px solid rgba(95,59,24,.13);
  color: rgba(45, 32, 20, .78);
  font-size: clamp(10px, min(.86vw, 1.35svh), 11.5px);
}
.welcome-cover__actions {
  margin-top: 0;
}
.welcome-cover__legal-line--headline {
  color: rgba(36, 24, 14, .92) !important;
  font-family: 'Songti SC', 'STSong', 'Noto Serif SC', Georgia, serif;
  font-weight: 430;
  letter-spacing: -.02em;
}
.welcome-cover__legal-line--headline + .welcome-cover__legal-line--headline {
  color: rgba(78, 52, 28, .88) !important;
}

@keyframes welcomeLegalConfirmIn {
  from {
    opacity: 0;
    transform: translateY(6px);
  }
  to {
    opacity: 1;
    transform: translateY(0);
  }
}

@media (max-height: 720px) and (min-width: 901px) {
  .welcome-cover__legal {
    margin-top: clamp(10px, 1.7svh, 18px);
  }
  .welcome-cover__legal-confirm {
    gap: 7px;
  }
  .welcome-cover__consent {
    padding-top: 7px;
    line-height: 1.3;
  }
  .welcome-cover__actions {
    gap: 6px;
  }
}

/* Welcome object refinement: centered seal, status table axis, and calmer luxury-card rhythm. */
.welcome-cover__object::after {
  order: 2;
}
.welcome-cover__seal {
  transform: translateX(.03em);
}
.welcome-cover__object div {
  align-items: center;
}
.welcome-cover__ribbon article {
  border-color: rgba(95,59,24,.105);
}
.welcome-cover__ribbon article::after {
  border-color: rgba(95,59,24,.16);
}
.welcome-cover__ribbon span {
  align-self: start;
}
.welcome-cover__ribbon strong {
  align-items: end;
}
.welcome-cover__ribbon p {
  align-self: start;
}

@media (max-height: 760px) and (min-width: 901px) {
  .welcome-cover__object {
    gap: 7px;
    padding: clamp(10px, 1.3vw, 14px);
  }
  .welcome-cover__object::after {
    height: clamp(8px, 1.35svh, 14px);
  }
  .welcome-cover__ribbon article {
    grid-template-rows: 11px clamp(28px, 4.4svh, 36px) minmax(0, 1fr);
    min-height: clamp(86px, 14.6svh, 108px);
    gap: 7px;
  }
  .welcome-cover__ribbon article::after {
    top: clamp(31px, 5.1svh, 40px);
  }
}

/* Responsive guardrails: viewport zoom or width changes should compact the UI, not erase text. */
.welcome-cover,
.flow-dashboard,
.flow-panel[data-panel='stack'],
.flow-panel[data-panel='stack'] .flow-panel__pane {
  -webkit-text-size-adjust: 100%;
  text-size-adjust: 100%;
}
.welcome-cover__topline,
.welcome-cover__copy,
.welcome-cover__promise,
.welcome-cover__legal,
.welcome-cover__object,
.welcome-cover__ribbon,
.welcome-cover__ribbon article,
.flow-dashboard,
.flow-dashboard__now,
.flow-dashboard__tile,
.flow-dashboard__actions,
.flow-panel[data-panel='stack'] .flow-panel__pane,
.flow-panel[data-panel='stack'] .flow-panel__head {
  min-width: 0;
}
.welcome-cover__ribbon p,
.welcome-cover__consent span {
  overflow-wrap: anywhere;
  word-break: auto-phrase;
}
.welcome-cover__ribbon strong {
  text-wrap: nowrap;
}
.welcome-cover__object dd {
  overflow-wrap: anywhere;
}
.welcome-cover h2 span,
.welcome-cover__topline span,
.welcome-cover__topline em,
.welcome-cover__kicker,
.welcome-cover__promise b,
.welcome-cover__legal-teaser,
.welcome-cover__object dt,
.welcome-cover__ribbon span,
.welcome-cover__ribbon strong,
.welcome-cover__primary,
.welcome-cover__secondary {
  white-space: nowrap;
}
.flow-dashboard {
  max-height: none !important;
  contain: layout paint;
}
.flow-dashboard__now,
.flow-dashboard__tile,
.flow-dashboard__actions {
  max-height: none !important;
}
.flow-dashboard__copy strong,
.flow-dashboard__copy em,
.flow-dashboard__tile strong,
.flow-dashboard__tile em,
.flow-dashboard__tile-summary,
.flow-dashboard__battery-item small,
.flow-dashboard__battery-item em {
  max-width: 100%;
  overflow: hidden !important;
  text-overflow: ellipsis !important;
  white-space: nowrap !important;
  overflow-wrap: normal;
}
.flow-dashboard__copy strong,
.flow-dashboard__tile strong {
  text-wrap: nowrap;
}
.flow-dashboard__actions {
  flex-wrap: wrap;
  align-content: center;
}
.flow-dashboard__ghost,
.flow-dashboard__stop {
  flex: 1 0 auto;
  min-width: max-content;
}
.flow-panel[data-panel='stack'] .flow-panel__head {
  height: auto !important;
  max-height: none !important;
}
.flow-panel[data-panel='stack'] .flow-panel__head span,
.flow-panel[data-panel='stack'] .flow-panel__head strong,
.flow-panel[data-panel='stack'] .flow-panel__head em {
  overflow: hidden !important;
  text-overflow: ellipsis !important;
  white-space: nowrap !important;
}

@media (max-width: 1080px), (max-height: 700px) {
  .welcome-cover {
    gap: clamp(10px, 1.8svh, 20px);
  }
  .welcome-cover__stage {
    grid-template-columns: minmax(0, 1fr) clamp(164px, 20vw, 218px);
    gap: clamp(18px, 4.2vw, 48px);
  }
  .welcome-cover__object {
    width: min(100%, 218px);
  }
  .welcome-cover__ribbon article {
    grid-template-rows: 11px clamp(26px, 4.2svh, 36px) minmax(0, 1fr);
  }
  .welcome-cover__ribbon article::after {
    top: clamp(30px, 4.7svh, 40px);
  }
  .flow-dashboard {
    grid-template-columns:
      minmax(136px, 1fr)
      repeat(2, minmax(116px, .76fr))
      minmax(88px, .5fr)
      minmax(92px, auto);
  }
}

@media (max-width: 760px), (max-height: 600px) {
  .welcome-cover {
    overflow: auto;
    scrollbar-width: thin;
  }
  .welcome-cover__stage {
    grid-template-columns: 1fr;
    align-items: start;
  }
  .welcome-cover__object {
    justify-self: stretch;
    width: 100%;
    border-radius: 24px;
  }
  .welcome-cover__object::after {
    display: none;
  }
  .flow-dashboard {
    grid-template-columns: repeat(5, minmax(112px, 1fr));
    align-items: stretch;
  }
}

/* Ribbon restore pass: return the four welcome cards to the quieter previous atelier feel. */
.welcome-cover__ribbon article {
  gap: clamp(8px, 1.1svh, 12px);
  min-width: 0;
}
.welcome-cover__ribbon p {
  text-overflow: ellipsis;
}
.setup-page[data-external-theme='dark'] .welcome-cover__ribbon article {
  border-color: rgba(222,176,108,.13);
  background:
    radial-gradient(100% 120% at 20% -30%, rgba(255,255,255,.09), transparent 60%),
    linear-gradient(180deg, rgba(255,255,255,.052), rgba(255,255,255,.025));
  box-shadow: inset 0 1px 0 rgba(255,255,255,.075), 0 12px 28px rgba(0,0,0,.14);
}

@media (max-width: 1080px), (max-height: 700px) {
  .welcome-cover__ribbon {
    grid-template-columns: repeat(4, minmax(118px, 1fr));
    gap: clamp(8px, 1.1vw, 12px);
    min-height: clamp(84px, 13.5svh, 106px);
    padding-top: clamp(10px, 1.7svh, 16px);
  }
  .welcome-cover__ribbon article {
    min-height: clamp(82px, 13svh, 102px);
    padding: clamp(10px, 1.45svh, 14px) clamp(10px, 1.22vw, 14px);
  }
  .welcome-cover__ribbon article::after {
    width: clamp(14px, 1.8vw, 20px);
  }
  .welcome-cover__ribbon strong {
    max-width: calc(100% - 24px);
    min-height: clamp(16px, 2.4svh, 20px);
    font-size: clamp(13px, min(1.2vw, 1.9svh), 15px);
  }
  .welcome-cover__ribbon p {
    font-size: clamp(8px, 1.02svh, 9.2px);
    line-height: 1.38;
  }
}

@media (max-width: 760px), (max-height: 600px) {
  .welcome-cover__ribbon {
    grid-template-columns: repeat(2, minmax(136px, 1fr));
  }
}

/* Small viewport final: keep hero text visible, preserve the nice seal/status card, and keep four cards in one row. */
@media (max-width: 760px) and (min-width: 521px) {
  .setup-page--welcome {
    overflow: hidden;
  }
  .welcome-cover {
    grid-template-rows: auto minmax(0, 1fr) auto;
    gap: clamp(10px, 1.8svh, 16px);
    padding: clamp(14px, 2.4svh, 20px) clamp(18px, 5vw, 28px);
    overflow: hidden;
  }
  .welcome-cover__topline {
    min-height: 32px;
    padding-bottom: clamp(8px, 1.2svh, 12px);
  }
  .welcome-cover__stage {
    display: grid;
    align-items: center;
    min-height: 0;
    overflow: visible !important;
  }
  .welcome-cover__copy {
    align-self: center;
    justify-content: center;
    min-height: 0;
    overflow: visible !important;
  }
  .welcome-cover__kicker,
  .welcome-cover h2 {
    display: block !important;
    visibility: visible !important;
    opacity: 1 !important;
  }
  .welcome-cover__kicker {
    margin-bottom: clamp(7px, 1.2svh, 10px);
    font-size: clamp(8.2px, 1.25svh, 9.8px);
  }
  .welcome-cover h2 {
    max-width: 100%;
    font-size: clamp(23px, min(4.7vw, 4.4svh), 30px);
    line-height: 1.05;
  }
  .welcome-cover h2 span {
    overflow: visible;
    text-overflow: clip;
    white-space: nowrap;
  }
  .welcome-cover__copy > p {
    display: block !important;
    max-width: 100%;
    margin-top: clamp(9px, 1.5svh, 12px);
    font-size: clamp(10px, 1.5svh, 11.2px);
    line-height: 1.55;
  }
  .welcome-cover__promise {
    display: grid !important;
    grid-template-columns: 1fr;
    gap: 0;
    max-width: 100%;
    margin-top: clamp(8px, 1.3svh, 10px);
  }
  .welcome-cover__promise span {
    padding-block: 4px;
    font-size: clamp(9px, 1.35svh, 10px);
    line-height: 1.2;
  }
  .welcome-cover__legal {
    margin-top: clamp(8px, 1.3svh, 10px);
  }
  .welcome-cover__legal-teaser {
    font-size: clamp(9px, 1.35svh, 10px);
  }
  .welcome-cover__object {
    display: grid !important;
    align-items: center;
    justify-self: stretch;
    max-height: none;
  }
  .welcome-cover__object::after {
    display: none;
  }
  .welcome-cover__seal {
    margin: 0;
  }
  .welcome-cover__object dl {
    min-width: 0;
    width: 100%;
  }
  .welcome-cover__object dt,
  .welcome-cover__object dd {
    white-space: nowrap;
  }
  .welcome-cover__ribbon {
    grid-template-columns: repeat(4, minmax(0, 1fr)) !important;
    min-height: clamp(104px, 16.5svh, 126px);
    overflow: visible;
  }
  .welcome-cover__ribbon article {
    min-height: clamp(100px, 15.8svh, 120px);
    border-radius: clamp(16px, 3vw, 22px);
  }
  .welcome-cover__ribbon article::after {
    width: clamp(12px, 2.6vw, 16px);
    top: clamp(9px, 1.3svh, 12px);
    right: clamp(8px, 1.45vw, 11px);
  }
  .welcome-cover__ribbon strong {
    max-width: calc(100% - 18px);
    min-height: clamp(15px, 2.3svh, 18px);
    line-height: 1.08;
    white-space: nowrap;
  }
}

@media (max-width: 640px) {
  .setup-page--welcome {
    max-height: none;
    overflow: auto;
  }
  .welcome-cover {
    min-height: 100%;
    height: auto;
    overflow: visible;
  }
  .welcome-cover__stage {
    overflow: visible !important;
  }
  .welcome-cover__kicker,
  .welcome-cover h2,
  .welcome-cover__copy > p,
  .welcome-cover__promise {
    display: block !important;
    visibility: visible !important;
  }
  .welcome-cover__ribbon {
    scrollbar-width: thin;
  }
}

/* Welcome composition final: continuous scaling, quiet index, no abrupt card/layout swap. */
.welcome-cover__stage {
  grid-template-columns: minmax(0, 1.05fr) minmax(230px, .72fr) !important;
  align-items: center;
  gap: clamp(22px, 5.5vw, 96px);
  overflow: visible !important;
}
.welcome-cover__object {
  position: relative;
  grid-template-columns: clamp(76px, 8.8vw, 118px) minmax(0, 1fr);
}
.welcome-cover__object::after {
  content: '';
  position: absolute;
  z-index: 0;
  left: clamp(44px, 7vw, 88px);
  top: 50%;
  width: clamp(152px, 19vw, 246px);
  height: auto;
  aspect-ratio: 1;
  border: 1px solid rgba(95,59,24,.13);
  border-radius: 50%;
  background:
    radial-gradient(circle at 48% 48%, rgba(255,255,255,.12), transparent 58%),
    rgba(255,255,255,.04);
  transform: translate(-50%, -50%);
  pointer-events: none;
}
.welcome-cover__seal {
  order: initial;
}
.welcome-cover__object dl {
  order: initial;
}
.welcome-cover__ribbon {
  display: grid;
  max-height: none !important;
  overflow: visible;
}
.welcome-cover__ribbon article {
  grid-template-columns: minmax(72px, max-content) 1px minmax(0, 1fr);
  grid-template-rows: auto minmax(0, 1fr);
  align-content: start;
  column-gap: clamp(14px, 1.55vw, 22px);
  row-gap: clamp(7px, 1svh, 10px);
}
.welcome-cover__ribbon article::after {
  display: block !important;
  content: '' !important;
  position: static !important;
  grid-column: 2;
  grid-row: 1 / 3;
  align-self: stretch;
  justify-self: center;
  width: 1px;
  min-height: clamp(78px, 12svh, 126px);
  height: auto;
  margin: 0;
  border: 0;
  border-radius: 999px;
  background: linear-gradient(180deg, rgba(139,82,37,.04), rgba(139,82,37,.34) 22%, rgba(139,82,37,.18) 74%, rgba(139,82,37,0));
  box-shadow: 0 0 0 1px rgba(255,255,255,.26);
  opacity: 1;
  top: auto !important;
  right: auto !important;
  transform: none !important;
}
.welcome-cover__ribbon span {
  grid-column: 1;
  grid-row: 1;
  padding-bottom: 0;
  border-bottom: 0;
}
.welcome-cover__ribbon span::after { content: none !important; }
.welcome-cover__ribbon strong {
  grid-column: 3;
  grid-row: 1;
  min-height: 0;
}
.welcome-cover__ribbon p {
  grid-column: 3;
  grid-row: 2;
}

@media (max-width: 760px) and (min-width: 521px) {
  .welcome-cover__stage {
    grid-template-columns: minmax(230px, 1fr) minmax(196px, .78fr) !important;
    gap: clamp(12px, 3vw, 20px);
  }
  .welcome-cover__object {
    grid-template-columns: clamp(56px, 10.4vw, 66px) minmax(0, 1fr);
  }
  .welcome-cover__object::after {
    left: clamp(34px, 7vw, 46px);
    width: clamp(122px, 24vw, 150px);
  }
  .welcome-cover__ribbon {
    gap: clamp(10px, 2vw, 16px);
    padding-top: clamp(12px, 1.8svh, 16px);
  }
  .welcome-cover__ribbon span {
    font-size: clamp(6.8px, .96svh, 7.8px);
    letter-spacing: .18em;
  }
  .welcome-cover__ribbon p {
    -webkit-line-clamp: 3;
  }
}

@media (max-width: 520px) {
  .welcome-cover__stage {
    grid-template-columns: 1fr !important;
    gap: clamp(14px, 2.4svh, 20px);
  }
  .welcome-cover__object {
    grid-template-columns: clamp(58px, 16vw, 72px) minmax(0, 1fr);
  }
  .welcome-cover__object::after {
    left: clamp(40px, 12vw, 56px);
    width: clamp(126px, 34vw, 162px);
  }
  .welcome-cover__ribbon {
    grid-template-columns: repeat(4, minmax(112px, 1fr)) !important;
    gap: 18px;
    overflow-x: auto;
    overflow-y: hidden;
    padding-bottom: 6px;
  }
}

@media (min-width: 761px) {
  .setup-page--welcome {
    --welcome-shell-gap: clamp(8px, 1.2vw, 14px);
    border-color: rgba(255, 255, 255, .34);
    box-shadow:
      inset 0 1px 0 rgba(255,255,255,.62),
      inset 1px 0 0 rgba(255,255,255,.46),
      inset -1px 0 0 rgba(95,59,24,.13),
      0 1px 0 rgba(255,255,255,.35) inset,
      0 30px 60px -30px rgba(31,57,68,.18);
  }
}

/* Seal/status restore: top medallion, bottom status table. */
.welcome-cover__object {
  display: flex !important;
  flex-direction: column;
  align-items: stretch;
  justify-content: center;
  justify-self: end;
  gap: clamp(8px, 1.35svh, 14px);
  width: min(100%, clamp(188px, 18vw, 260px));
  min-height: clamp(214px, 38svh, 300px);
  max-height: none;
  padding: clamp(10px, 1.25vw, 16px);
  overflow: hidden;
  border-radius: 999px 999px clamp(24px, 2.4vw, 30px) clamp(24px, 2.4vw, 30px);
  border-color: rgba(95, 59, 24, .16);
  background:
    radial-gradient(circle at 50% 0%, rgba(255,255,255,.82), rgba(255,255,255,.2) 44%, transparent 66%),
    linear-gradient(180deg, rgba(255, 251, 244, .44), rgba(214, 176, 130, .1));
  box-shadow:
    inset 0 1px 0 rgba(255,255,255,.72),
    0 22px 52px rgba(63, 39, 18, .085);
}
.welcome-cover__object::after {
  display: none !important;
}
.welcome-cover__seal {
  position: relative;
  z-index: 1;
  align-self: center;
  width: min(110px, 16.5svh, 22vw);
  margin: 0 auto clamp(2px, .7svh, 6px);
  font-size: clamp(30px, min(4.8vw, 7svh), 50px);
  box-shadow:
    inset 0 0 0 clamp(9px, 1.2vw, 14px) rgba(255, 247, 233, .52),
    0 18px 32px rgba(92, 54, 22, .13);
}
.welcome-cover__object dl {
  position: relative;
  z-index: 1;
  width: 100%;
  min-width: 0;
  border-radius: clamp(16px, 2vw, 22px);
  border-color: rgba(95,59,24,.14);
  background: rgba(255, 252, 247, .38);
}
.welcome-cover__object div {
  min-height: clamp(28px, 3.9svh, 36px);
  padding: clamp(6px, .85svh, 9px) clamp(10px, 1.15vw, 14px);
  background: rgba(255, 252, 247, .34);
}
.welcome-cover__object dt,
.welcome-cover__object dd {
  font-size: clamp(9.4px, min(.88vw, 1.32svh), 11px);
  line-height: 1.18;
  white-space: nowrap;
}

@media (max-width: 760px) and (min-width: 521px) {
  .welcome-cover__object {
    gap: clamp(6px, 1svh, 9px);
    width: min(100%, clamp(176px, 33vw, 202px));
    min-height: clamp(218px, 35svh, 276px);
    padding: clamp(9px, 1.25svh, 12px);
    border-radius: 999px 999px clamp(22px, 4vw, 28px) clamp(22px, 4vw, 28px);
  }
  .welcome-cover__seal {
    width: clamp(72px, 15svh, 96px);
    margin-bottom: clamp(2px, .7svh, 5px);
    font-size: clamp(30px, 6.2svh, 42px);
    box-shadow: inset 0 0 0 8px rgba(255, 247, 233, .52), 0 10px 20px rgba(92, 54, 22, .12);
  }
  .welcome-cover__object div {
    min-height: clamp(24px, 3.25svh, 29px);
    padding: 5px 8px;
  }
  .welcome-cover__object dt,
  .welcome-cover__object dd {
    font-size: clamp(8.5px, 1.24svh, 9.7px);
  }
}

@media (max-width: 520px) {
  .welcome-cover__object {
    display: flex !important;
    justify-self: stretch;
    width: 100%;
    min-height: clamp(210px, 34svh, 270px);
  }
}

/* Welcome ribbon final: quiet editorial columns with tall dividers between cards. */
.welcome-cover__ribbon article {
  position: relative !important;
  display: flex !important;
  flex-direction: column !important;
  align-items: flex-start !important;
  justify-content: flex-start !important;
  border: 0 !important;
  border-radius: 0 !important;
  background: transparent !important;
  background-image: none !important;
  box-shadow: none !important;
  overflow: visible !important;
}
.welcome-cover__ribbon article::after,
.welcome-cover__ribbon span::before,
.welcome-cover__ribbon span::after,
.welcome-cover__ribbon strong::before,
.welcome-cover__ribbon strong::after { display: none !important; content: none !important; }
.welcome-cover__ribbon article:not(:first-child)::before {
  display: block !important;
  content: '' !important;
  position: absolute !important;
  left: 0;
  width: 1px;
}
.welcome-cover__ribbon span {
  display: block !important;
  margin: 0 0 clamp(12px, 1.7svh, 18px) !important;
  white-space: nowrap !important;
  border: 0 !important;
  background: transparent !important;
  box-shadow: none !important;
}
.welcome-cover__ribbon strong {
  display: block !important;
  max-width: 100% !important;
  margin: 0 0 clamp(8px, 1.2svh, 12px) !important;
  font-family: 'Songti SC', 'STSong', 'Noto Serif SC', Georgia, serif !important;
  letter-spacing: -.03em !important;
  border: 0 !important;
  background: transparent !important;
  box-shadow: none !important;
}
.welcome-cover__ribbon p {
  display: -webkit-box !important;
  max-width: 100% !important;
  margin: 0 !important;
  overflow: hidden !important;
  letter-spacing: .01em !important;
  overflow-wrap: anywhere !important;
  word-break: auto-phrase !important;
  -webkit-box-orient: vertical !important;
}

/* Welcome rhythm final: one top rule, symmetric columns, no bottom ghost rule. */
.welcome-cover::after {
  display: none !important;
  content: none !important;
}
.setup-page--welcome,
.welcome-cover {
  border-bottom-color: transparent !important;
}
.setup-page.setup-page--welcome,
.setup-page.setup-page--welcome[data-external-theme='dark'],
.setup-page.setup-page--welcome[data-external-theme='light'] {
  border-bottom-color: transparent !important;
}
.welcome-cover__ribbon {
  gap: 0 !important;
  border-top: 1px solid rgba(95, 59, 24, .095) !important;
  border-bottom: 0 !important;
  box-shadow: none !important;
}
.welcome-cover__ribbon article:not(:first-child)::before {
  top: 0;
}
.welcome-cover__ribbon span {
  font-weight: 720 !important;
}
.welcome-cover__ribbon strong {
  font-weight: 430 !important;
}

@media (min-width: 761px) {
  .setup-page--welcome .welcome-cover {
    margin: var(--welcome-shell-gap) !important;
    height: calc(100% - var(--welcome-shell-gap) * 2) !important;
  }
}

@media (max-width: 760px) and (min-width: 521px) {
  .welcome-cover__ribbon article {
    padding:
      clamp(12px, 1.75svh, 18px)
      clamp(10px, 1.65vw, 14px)
      0 !important;
  }
  .welcome-cover__ribbon strong {
    font-size: clamp(12.5px, min(2vw, 1.85svh), 14.5px) !important;
  }
  .welcome-cover__ribbon p {
    font-size: clamp(7.8px, 1.08svh, 9px) !important;
    line-height: 1.42 !important;
  }
}

/* Welcome ribbon compact pass: keep the step strip present, but never let it overpower the hero. */
.welcome-cover__ribbon {
  grid-template-columns: repeat(4, minmax(132px, 1fr)) !important;
  align-items: stretch !important;
  min-height: clamp(58px, 8.4svh, 78px) !important;
  padding-top: clamp(6px, .82svh, 10px) !important;
  overflow-x: auto !important;
  overflow-y: hidden !important;
  border-top-color: rgba(95, 59, 24, .075) !important;
  scrollbar-width: none;
}
.welcome-cover__ribbon::-webkit-scrollbar {
  display: none;
}
.welcome-cover__ribbon article {
  min-height: clamp(54px, 7.6svh, 72px) !important;
  padding:
    clamp(6px, .78svh, 9px)
    clamp(12px, 1.25vw, 18px)
    0 !important;
}
.welcome-cover__ribbon article:not(:first-child)::before {
  bottom: clamp(2px, .4svh, 5px) !important;
  background: linear-gradient(180deg, rgba(139,82,37,.035), rgba(139,82,37,.12) 22%, rgba(139,82,37,.055) 82%, rgba(139,82,37,0)) !important;
}
.welcome-cover__ribbon span {
  margin-bottom: clamp(2px, .32svh, 4px) !important;
  color: rgba(139, 82, 37, .46) !important;
  font-size: clamp(7px, .52vw, 8px) !important;
  line-height: 1 !important;
  letter-spacing: .2em !important;
}
.welcome-cover__ribbon strong {
  margin-bottom: clamp(2px, .26svh, 4px) !important;
  overflow: visible !important;
  color: rgba(36, 23, 14, .7) !important;
  font-size: clamp(12px, .82vw, 13.8px) !important;
  line-height: 1.18 !important;
  text-overflow: clip !important;
  white-space: nowrap !important;
}
.welcome-cover__ribbon p {
  color: rgba(83, 61, 40, .42) !important;
  font-size: clamp(7.8px, .58vw, 9px) !important;
  line-height: 1.24 !important;
  -webkit-line-clamp: 2 !important;
}

/* Safety statement final: formal heavy paper, with a slow typewriter-like line reveal. */
.welcome-cover__legal-layer {
  inset: 50% auto auto 50% !important;
  width: min(780px, calc(100% - clamp(34px, 8vw, 96px))) !important;
  max-height: min(600px, calc(100% - clamp(40px, 9svh, 92px))) !important;
  box-sizing: border-box !important;
  grid-template-rows: auto minmax(0, 1fr) auto !important;
  padding: clamp(24px, 3.3vw, 40px) clamp(26px, 4.6vw, 54px) clamp(22px, 3vw, 34px) !important;
  gap: clamp(10px, 1.55svh, 16px) !important;
  overflow: visible !important;
  border: 1px solid rgba(69, 45, 25, .24) !important;
  border-top-color: rgba(69, 45, 25, .42) !important;
  border-radius: clamp(8px, 1.2vw, 14px) !important;
  background:
    linear-gradient(90deg, rgba(73, 49, 28, .04) 1px, transparent 1px) 0 0 / 22px 100%,
    linear-gradient(180deg, rgba(73, 49, 28, .045) 1px, transparent 1px) 0 0 / 100% 28px,
    radial-gradient(120% 140% at 12% 0%, rgba(255,255,255,.68), rgba(255,255,255,.08) 46%, transparent 64%),
    linear-gradient(180deg, rgba(255, 250, 241, .98), rgba(239, 226, 207, .94)) !important;
  box-shadow:
    inset 0 1px 0 rgba(255,255,255,.86),
    inset 0 -1px 0 rgba(69, 45, 25, .1),
    0 30px 86px rgba(42, 27, 14, .18) !important;
  backdrop-filter: blur(8px) saturate(1.02) !important;
  transform: translate(-50%, -50%) !important;
}
.welcome-cover__legal-layer::before {
  content: '';
  position: absolute;
  inset: clamp(9px, 1.25vw, 14px);
  z-index: -1;
  border: 1px solid rgba(73, 49, 28, .08);
  border-radius: calc(clamp(8px, 1.2vw, 14px) - 3px);
  background:
    radial-gradient(circle at 12% 20%, rgba(116, 77, 42, .04), transparent 32%),
    linear-gradient(180deg, rgba(255,255,255,.22), rgba(255,255,255,.05));
  pointer-events: none;
}
.welcome-cover__legal-layer-kicker {
  color: rgba(94, 61, 34, .56) !important;
  font-size: clamp(7.5px, .58vw, 8.8px) !important;
  letter-spacing: .38em !important;
}
.welcome-cover__legal-meta {
  position: relative !important;
  display: flex !important;
  align-items: baseline !important;
  justify-content: center !important;
  gap: clamp(12px, 2vw, 24px) !important;
  min-width: 0 !important;
  padding-bottom: clamp(6px, .85svh, 10px) !important;
  border-bottom: 1px solid rgba(70, 45, 24, .13) !important;
}
.welcome-cover__legal-read-note {
  position: absolute;
  right: 0;
  top: 50%;
  color: rgba(68, 43, 24, .36);
  font-family: 'Noto Serif SC', 'Songti SC', 'STSong', Georgia, serif;
  font-size: clamp(7.5px, .58vw, 9px);
  font-weight: 520;
  letter-spacing: .18em;
  line-height: 1;
  transform: translateY(-50%);
  white-space: nowrap;
}
.welcome-cover__legal-lines {
  display: block !important;
  position: relative !important;
  justify-self: center !important;
  inline-size: min(100%, 640px) !important;
  width: min(100%, 640px) !important;
  max-width: 640px !important;
  min-width: 0 !important;
  box-sizing: border-box !important;
  gap: clamp(6px, .82svh, 9px) !important;
  padding: clamp(4px, .65svh, 7px) 0 0 !important;
  overflow: visible !important;
}
.welcome-cover__legal-lines p {
  position: relative;
  display: block !important;
  box-sizing: border-box !important;
  inline-size: 100% !important;
  width: 100%;
  max-width: 100%;
  min-width: 0 !important;
  margin-block: 0 clamp(1px, .24svh, 3px) !important;
  color: rgba(32, 22, 14, .86) !important;
  font-family: 'Songti SC', 'STSong', 'Noto Serif SC', Georgia, serif;
  font-size: clamp(11px, min(.9vw, 1.5svh), 12.8px) !important;
  line-height: 1.62 !important;
  letter-spacing: .015em;
  text-align: left !important;
  overflow-wrap: break-word !important;
  opacity: 1 !important;
  transform: none !important;
  animation: none !important;
  animation-delay: 0ms !important;
}
.welcome-cover__legal-lines p::before {
  content: attr(data-line);
  display: block;
  inline-size: 100%;
  width: 100%;
  min-width: 0;
  visibility: hidden;
  white-space: normal;
  pointer-events: none;
}
.welcome-cover__legal-lines p::after {
  display: none !important;
  content: none !important;
}
.welcome-cover__legal-text {
  position: absolute;
  inset: 0;
  display: block !important;
  box-sizing: border-box;
  min-width: 0;
  inline-size: 100%;
  width: 100%;
  padding-left: inherit;
  text-align: inherit;
  text-indent: inherit;
  white-space: normal;
}
.welcome-cover__legal-line--headline .welcome-cover__legal-text {
  text-align: center;
  display: block !important;
  white-space: nowrap;
}
.welcome-cover__legal-char {
  position: relative;
  display: inline-block;
  min-width: 0;
  opacity: 1;
  vertical-align: baseline;
}
.welcome-cover__legal-char::after {
  content: '';
  position: absolute;
  right: -.34em;
  top: .1em;
  z-index: 3;
  width: .45em;
  height: 1.16em;
  background:
    linear-gradient(rgba(40, 27, 16, .72), rgba(40, 27, 16, .72)) center / 1px 100% no-repeat,
    linear-gradient(rgba(40, 27, 16, .56), rgba(40, 27, 16, .56)) center top / 100% 1px no-repeat,
    linear-gradient(rgba(40, 27, 16, .56), rgba(40, 27, 16, .56)) center bottom / 100% 1px no-repeat;
  opacity: 0;
  animation: welcomeLegalMainCaret var(--cursor-duration) linear forwards;
  animation-delay: var(--cursor-delay);
  pointer-events: none;
}
.welcome-cover__legal-glyph {
  display: inline-block;
  opacity: 0;
  transform: translateY(.12em);
  animation: welcomeLegalGlyphIn .18s cubic-bezier(.2, .9, .22, 1) forwards;
  animation-delay: var(--char-delay);
  will-change: opacity, transform;
}
.welcome-cover__legal-pinyin {
  position: absolute;
  left: 50%;
  top: 1.54em;
  z-index: 2;
  display: inline-flex;
  align-items: center;
  justify-content: center;
  min-width: max(46px, 2.7em);
  min-height: max(24px, 1.55em);
  padding: .4em .92em .42em;
  border: 1px solid rgba(73, 49, 28, .24);
  border-radius: 7px;
  background: rgba(255, 252, 245, .98);
  box-shadow:
    0 12px 28px rgba(50, 34, 20, .16),
    inset 0 1px 0 rgba(255,255,255,.8);
  color: rgba(48, 31, 16, .9);
  font-family: ui-monospace, SFMono-Regular, Menlo, Consolas, monospace;
  font-size: max(13px, .92em);
  font-weight: 760;
  line-height: 1.05;
  letter-spacing: .08em;
  opacity: 0;
  transform: translate(-50%, -1px);
  animation: welcomeLegalPinyinFrame var(--pinyin-frame-duration) ease forwards;
  animation-delay: var(--pinyin-delay);
  pointer-events: none;
  white-space: nowrap;
}
.welcome-cover__legal-pinyin-letter {
  display: inline-block;
  max-width: 0;
  overflow: hidden;
  opacity: 0;
  transform: translateY(.18em);
  animation: welcomeLegalPinyinLetterType var(--letter-duration) cubic-bezier(.18, .82, .26, 1) forwards;
  animation-delay: var(--letter-delay);
  will-change: max-width, opacity, transform;
}
.welcome-cover__legal-line--headline {
  display: block !important;
  padding-inline: 0 !important;
  font-size: clamp(17px, min(1.65vw, 2.45svh), 22px) !important;
  line-height: 1.24 !important;
  text-align: center !important;
  white-space: nowrap !important;
}
.welcome-cover__legal-lines > .welcome-cover__legal-line--headline {
  text-align: center !important;
}
.welcome-cover__legal-lines > .welcome-cover__legal-line--headline > .welcome-cover__legal-text {
  text-align: center !important;
}
.welcome-cover__legal-line--headline + .welcome-cover__legal-line--headline {
  font-size: clamp(14px, min(1.24vw, 2svh), 18px) !important;
  margin-top: clamp(2px, .35svh, 4px) !important;
  margin-bottom: clamp(9px, 1.2svh, 13px) !important;
}
.welcome-cover__legal-lines p:not(.welcome-cover__legal-line--headline) {
  max-width: 100% !important;
  padding-left: 2.18em !important;
  text-indent: -2.18em !important;
  color: rgba(38, 26, 16, .82) !important;
  letter-spacing: .025em;
  text-align: justify !important;
  text-align-last: left !important;
}
.welcome-cover__legal-ack {
  justify-self: center !important;
  align-self: end !important;
  min-height: 36px !important;
  min-width: clamp(128px, 18vw, 172px) !important;
  padding: 0 clamp(18px, 2.2vw, 26px) !important;
  border-radius: 6px !important;
  background: rgba(35, 24, 15, .94) !important;
  box-shadow: 0 8px 22px rgba(35, 24, 15, .14);
  color: #fff9ef !important;
  letter-spacing: .08em !important;
}
.welcome-cover__legal-close {
  top: clamp(12px, 1.8svh, 18px) !important;
  right: clamp(14px, 2vw, 24px) !important;
}

@media (max-width: 760px) {
  .welcome-cover__ribbon {
    grid-template-columns: repeat(4, minmax(118px, 1fr)) !important;
  }
  .welcome-cover__ribbon article {
    padding:
      clamp(6px, .8svh, 8px)
      clamp(9px, 1.45vw, 12px)
      0 !important;
  }
  .welcome-cover__ribbon strong {
    font-size: clamp(11px, 1.55vw, 12.8px) !important;
  }
  .welcome-cover__ribbon p {
    font-size: clamp(7.4px, .95svh, 8.4px) !important;
    line-height: 1.24 !important;
  }
  .welcome-cover__legal-layer {
    width: min(100% - 24px, 620px) !important;
    max-height: calc(100% - 28px) !important;
    padding: 20px 18px !important;
  }
  .welcome-cover__legal-lines p {
    margin-block-end: 2px !important;
  }
  .welcome-cover__legal-line--headline {
    padding-inline: 0 !important;
  }
  .welcome-cover__legal-read-note {
    right: 50%;
    top: calc(100% + 6px);
    transform: translateX(50%);
  }
  .welcome-cover__legal-line--headline + .welcome-cover__legal-line--headline {
    margin-top: clamp(9px, 1.2svh, 13px);
  }
}

/* Legal document hardening: headline typing and body paragraphs must not share layout mechanics. */
.welcome-cover__legal-layer .welcome-cover__legal-lines {
  display: grid !important;
  grid-auto-rows: auto !important;
  align-content: start !important;
  justify-self: center !important;
  inline-size: min(100%, 680px) !important;
  width: min(100%, 680px) !important;
  max-width: 680px !important;
  min-width: 0 !important;
  box-sizing: border-box !important;
  gap: clamp(5px, .8svh, 9px) !important;
  padding: clamp(4px, .6svh, 7px) clamp(20px, 3.2vw, 34px) 0 !important;
  overflow: visible !important;
}
.welcome-cover__legal-layer .welcome-cover__legal-lines > p {
  position: relative !important;
  display: block !important;
  inline-size: 100% !important;
  width: 100% !important;
  max-width: 100% !important;
  min-width: 0 !important;
  box-sizing: border-box !important;
  margin: 0 !important;
  color: rgba(34, 23, 14, .88) !important;
  font-family: 'Songti SC', 'STSong', 'Noto Serif SC', Georgia, serif !important;
  opacity: 1 !important;
  transform: none !important;
  animation: none !important;
}
.welcome-cover__legal-layer .welcome-cover__legal-lines > p::before,
.welcome-cover__legal-layer .welcome-cover__legal-lines > p::after {
  content: none !important;
  display: none !important;
}
.welcome-cover__legal-layer .welcome-cover__legal-line--headline {
  padding: 0 !important;
  text-indent: 0 !important;
  white-space: nowrap !important;
}
.welcome-cover__legal-layer .welcome-cover__legal-line--headline .welcome-cover__legal-text {
  position: static !important;
  inset: auto !important;
  display: inline-block !important;
  inline-size: auto !important;
  width: auto !important;
  max-width: 100% !important;
  min-width: 0 !important;
  padding: 0 !important;
  text-align: center !important;
  white-space: nowrap !important;
}
.welcome-cover__legal-layer .welcome-cover__legal-lines > p.welcome-cover__legal-line--body {
  display: block !important;
  padding: 0 0 0 2.35em !important;
  color: rgba(38, 26, 16, .84) !important;
  font-size: clamp(11.5px, min(.92vw, 1.55svh), 13.2px) !important;
  font-weight: 430 !important;
  letter-spacing: .035em !important;
  text-align: left !important;
  text-align-last: auto !important;
  white-space: normal !important;
  word-break: normal !important;
  overflow-wrap: anywhere !important;
}
@media (max-width: 760px) {
  .welcome-cover__legal-layer .welcome-cover__legal-lines {
    width: 100% !important;
    max-width: 100% !important;
  }
  .welcome-cover__legal-layer .welcome-cover__legal-lines > p.welcome-cover__legal-line--body {
    padding-left: 2.1em !important;
    text-indent: -2.1em !important;
    font-size: clamp(11px, 3.1vw, 12.4px) !important;
  }
}

/* Narrow-screen safety: the status medallion must never sit on top of the legal entry. */
.setup-page--welcome .welcome-cover__legal-layer {
  position: fixed !important;
  inset: 50% auto auto 50% !important;
  z-index: 80 !important;
  width: min(780px, calc(100vw - 28px)) !important;
  max-height: min(600px, calc(100dvh - 28px)) !important;
}

@media (max-width: 520px) {
  .setup-page--welcome {
    overflow: hidden !important;
  }
  .setup-page--welcome .welcome-cover {
    grid-template-rows: auto minmax(0, 1fr) auto !important;
    overflow: auto !important;
  }
  .setup-page--welcome .welcome-cover__stage {
    display: flex !important;
    flex-direction: column !important;
    align-items: stretch !important;
    justify-content: flex-start !important;
    min-height: 0 !important;
    overflow: visible !important;
  }
  .setup-page--welcome .welcome-cover__copy {
    position: relative !important;
    z-index: 3 !important;
    display: block !important;
    align-self: stretch !important;
    justify-content: flex-start !important;
    width: 100% !important;
    height: auto !important;
    min-height: auto !important;
    overflow: visible !important;
  }
  .setup-page--welcome .welcome-cover__legal {
    position: relative !important;
    z-index: 6 !important;
    width: 100% !important;
    margin-top: clamp(9px, 1.6svh, 12px) !important;
  }
  .setup-page--welcome .welcome-cover__legal-teaser {
    position: relative !important;
    z-index: 7 !important;
    pointer-events: auto !important;
  }
  .setup-page--welcome .welcome-cover__object {
    position: relative !important;
    z-index: 1 !important;
    width: 100% !important;
    pointer-events: auto !important;
  }
  .setup-page--welcome .welcome-cover__ribbon {
    position: relative !important;
    z-index: 2 !important;
  }
}

/* Legal reading direction fix: title is static; numbered clauses are the only typed text. */
.welcome-cover__legal-layer .welcome-cover__legal-line--headline {
  min-height: 0 !important;
  color: rgba(34, 23, 14, .92) !important;
  text-align: center !important;
}
.welcome-cover__legal-layer .welcome-cover__legal-title-text {
  display: block !important;
  width: 100% !important;
  color: inherit !important;
  font-family: 'Songti SC', 'STSong', 'Noto Serif SC', Georgia, serif !important;
  opacity: 1 !important;
  transform: none !important;
  animation: none !important;
  white-space: nowrap !important;
}
.welcome-cover__legal-layer .welcome-cover__legal-line--headline .welcome-cover__legal-char,
.welcome-cover__legal-layer .welcome-cover__legal-line--headline .welcome-cover__legal-glyph,
.welcome-cover__legal-layer .welcome-cover__legal-line--headline .welcome-cover__legal-pinyin {
  display: none !important;
}
.welcome-cover__legal-layer .welcome-cover__legal-lines > p.welcome-cover__legal-line--body {
  padding-left: 2.35em !important;
  text-indent: -2.35em !important;
  min-height: 2.05em !important;
  line-height: 2.05 !important;
}
.welcome-cover__legal-layer .welcome-cover__legal-line--body .welcome-cover__legal-text {
  position: static !important;
  inset: auto !important;
  display: block !important;
  width: 100% !important;
  max-width: 100% !important;
  min-width: 0 !important;
  padding: 0 !important;
  text-align: inherit !important;
  text-indent: inherit !important;
  white-space: normal !important;
}
.welcome-cover__legal-layer .welcome-cover__legal-line--body .welcome-cover__legal-char {
  display: inline !important;
  position: relative !important;
  width: auto !important;
  min-width: 0 !important;
  max-width: none !important;
  overflow: visible !important;
  opacity: 1 !important;
  text-indent: 0 !important;
  vertical-align: baseline !important;
  animation: none !important;
}
.welcome-cover__legal-layer .welcome-cover__legal-line--body .welcome-cover__legal-char::after {
  content: none !important;
  display: none !important;
  animation: none !important;
}
.welcome-cover__legal-layer .welcome-cover__legal-line--body .welcome-cover__legal-char--composing {
  display: inline-block !important;
  width: 0 !important;
  max-width: 0 !important;
}
.welcome-cover__legal-layer .welcome-cover__legal-line--body .welcome-cover__legal-char--composing::after {
  content: '' !important;
  position: absolute !important;
  left: -.04em !important;
  top: .12em !important;
  z-index: 4 !important;
  display: block !important;
  width: .5em !important;
  height: 1.18em !important;
  background:
    linear-gradient(rgba(40, 27, 16, .72), rgba(40, 27, 16, .72)) center / 1px 100% no-repeat,
    linear-gradient(rgba(40, 27, 16, .5), rgba(40, 27, 16, .5)) center top / 100% 1px no-repeat,
    linear-gradient(rgba(40, 27, 16, .5), rgba(40, 27, 16, .5)) center bottom / 100% 1px no-repeat;
  opacity: .86;
  animation: welcomeLegalComposingCaret 1.2s steps(1, end) infinite !important;
  pointer-events: none;
}
.welcome-cover__legal-layer .welcome-cover__legal-line--body .welcome-cover__legal-glyph {
  display: inline-block !important;
  width: auto !important;
  min-width: .78em !important;
  opacity: 1 !important;
  text-indent: 0 !important;
  filter: none !important;
  transform: none !important;
  animation: welcomeLegalGlyphIn .12s cubic-bezier(.2, .9, .22, 1) both !important;
}
.welcome-cover__legal-layer .welcome-cover__legal-line--body .welcome-cover__legal-pinyin {
  left: 0 !important;
  top: .88em !important;
  min-width: 74px !important;
  min-height: 28px !important;
  padding: .4em 1em .42em !important;
  font-size: 14px !important;
  opacity: 1 !important;
  transform: translateX(-50%) !important;
  animation: none !important;
}
.welcome-cover__legal-layer .welcome-cover__legal-lines > p.welcome-cover__legal-line--body:last-child {
  padding-bottom: clamp(38px, 6svh, 46px) !important;
}
.welcome-cover__legal-layer .welcome-cover__legal-line--body .welcome-cover__legal-pinyin-letter {
  display: inline-block !important;
  max-width: none !important;
  min-width: .56em !important;
  overflow: visible !important;
  opacity: 1 !important;
  transform: none !important;
  animation: none !important;
}

@media (max-width: 760px) {
  .welcome-cover__legal-layer .welcome-cover__legal-lines {
    padding-inline: clamp(14px, 4.8vw, 22px) !important;
  }
  .welcome-cover__legal-layer .welcome-cover__legal-lines > p.welcome-cover__legal-line--body {
    min-height: 4.36em !important;
    line-height: 2.18 !important;
  }
}

@keyframes welcomeLegalBodyCharFlowIn {
  from {
    width: 0;
    max-width: 0;
  }
  to {
    width: 1em;
    max-width: 1em;
  }
}
@keyframes welcomeLegalComposingCaret {
  0%,
  64% {
    opacity: .86;
  }
  65%,
  100% {
    opacity: .18;
  }
}

/* Formal legal sheet: a white document nested inside the existing glass language. */
.welcome-cover__legal-backdrop {
  position: fixed;
  inset: 0;
  z-index: 80;
  display: grid;
  place-items: center;
  box-sizing: border-box;
  padding: clamp(10px, 2.4vw, 28px);
  overflow: hidden;
  background: rgba(12, 11, 10, .38);
  backdrop-filter: blur(7px) saturate(.82);
  -webkit-backdrop-filter: blur(7px) saturate(.82);
}
.setup-page--welcome .welcome-cover__legal-backdrop .welcome-cover__legal-layer {
  --legal-grid-x: 24px;
  --legal-grid-y: 28px;
  position: relative !important;
  inset: auto !important;
  z-index: 1 !important;
  width: min(780px, 100%) !important;
  max-width: 780px !important;
  max-height: calc(100dvh - clamp(20px, 4.8vw, 56px)) !important;
  box-sizing: border-box !important;
  padding:
    clamp(24px, 4.2svh, 38px)
    clamp(30px, 4.2vw, 54px)
    clamp(22px, 3.4svh, 32px) !important;
  gap: clamp(10px, 1.5svh, 15px) !important;
  overflow: visible !important;
  border: 1px solid rgba(255, 255, 255, .42) !important;
  border-top: 1px solid rgba(255, 255, 255, .68) !important;
  border-radius: clamp(18px, 2.2vw, 24px) !important;
  background:
    radial-gradient(ellipse 72% 76% at 50% 54%, rgba(248, 242, 233, .19) 0 38%, transparent 72%),
    linear-gradient(90deg, rgba(255, 255, 255, .075) 1px, transparent 1px) 0 0 / var(--legal-grid-x) 100%,
    linear-gradient(180deg, rgba(255, 255, 255, .065) 1px, transparent 1px) 0 0 / 100% var(--legal-grid-y),
    linear-gradient(90deg, rgba(72, 48, 29, .075) 1px, transparent 1px) 0 0 / calc(var(--legal-grid-x) * 4) 100%,
    linear-gradient(180deg, rgba(72, 48, 29, .065) 1px, transparent 1px) 0 0 / 100% calc(var(--legal-grid-y) * 4),
    radial-gradient(110% 150% at 10% 0%, rgba(255, 255, 255, .24), transparent 58%),
    linear-gradient(145deg, rgba(255, 255, 255, .32), rgba(235, 226, 214, .15)) !important;
  box-shadow:
    inset 0 1px 0 rgba(255, 255, 255, .62),
    inset 0 -1px 0 rgba(255, 255, 255, .1),
    0 34px 90px rgba(0, 0, 0, .28) !important;
  color: #171513 !important;
  backdrop-filter: blur(26px) saturate(1.3) brightness(1.06) !important;
  -webkit-backdrop-filter: blur(26px) saturate(1.3) brightness(1.06) !important;
  transform: none !important;
}
.setup-page--welcome .welcome-cover__legal-backdrop .welcome-cover__legal-layer::before {
  inset: 9px !important;
  z-index: 0 !important;
  border: 1px solid rgba(255, 255, 255, .24) !important;
  border-radius: clamp(13px, 1.7vw, 19px) !important;
  background:
    linear-gradient(135deg, rgba(255, 255, 255, .15), transparent 42%),
    linear-gradient(315deg, rgba(88, 58, 35, .035), transparent 44%) !important;
}
.setup-page--welcome .welcome-cover__legal-backdrop .welcome-cover__legal-layer > * {
  position: relative;
  z-index: 1;
}
.setup-page--welcome .welcome-cover__legal-meta {
  min-height: 20px !important;
  padding: 0 0 clamp(8px, 1.15svh, 11px) !important;
  border-bottom: 1px solid rgba(255, 255, 255, .28) !important;
}
.setup-page--welcome .welcome-cover__legal-layer-kicker {
  color: rgba(255, 255, 255, .78) !important;
  font-size: clamp(7.5px, .55vw, 8.5px) !important;
  font-weight: 700 !important;
  letter-spacing: .34em !important;
}
.setup-page--welcome .welcome-cover__legal-read-note {
  color: rgba(255, 255, 255, .7) !important;
  font-size: clamp(8px, .6vw, 9px) !important;
  font-weight: 500 !important;
  letter-spacing: .12em !important;
}
.setup-page--welcome .welcome-cover__legal-layer .welcome-cover__legal-lines {
  width: min(100%, 650px) !important;
  max-width: 650px !important;
  padding:
    clamp(17px, 2.6svh, 24px)
    clamp(22px, 2.8vw, 34px)
    clamp(15px, 2.2svh, 21px) !important;
  gap: clamp(5px, .72svh, 8px) !important;
  border: 1px solid rgba(94, 82, 68, .25) !important;
  border-top: 3px solid #27231f !important;
  border-radius: 2px !important;
  background:
    linear-gradient(180deg, rgba(255, 255, 255, .985), rgba(255, 253, 249, .965)),
    #fffefb !important;
  box-shadow:
    0 1px 0 rgba(255, 255, 255, .94) inset,
    0 7px 18px rgba(21, 17, 13, .11),
    0 0 0 1px rgba(255, 255, 255, .22) !important;
}
.setup-page--welcome .welcome-cover__legal-title-text {
  color: #171513 !important;
  font-family: 'Songti SC', 'STSong', 'Noto Serif SC', Georgia, serif !important;
}
.setup-page--welcome #welcome-legal-title .welcome-cover__legal-title-text {
  font-size: clamp(19px, min(1.65vw, 2.7svh), 24px) !important;
  font-weight: 700 !important;
  letter-spacing: .15em !important;
  line-height: 1.32 !important;
}
.setup-page--welcome .welcome-cover__legal-line--headline + .welcome-cover__legal-line--headline .welcome-cover__legal-title-text {
  font-size: clamp(13px, min(1.05vw, 1.85svh), 16px) !important;
  font-weight: 500 !important;
  letter-spacing: .12em !important;
  line-height: 1.36 !important;
}
.setup-page--welcome .welcome-cover__legal-layer .welcome-cover__legal-lines > p.welcome-cover__legal-line--body {
  color: #24211e !important;
  font-size: clamp(11.5px, min(.9vw, 1.55svh), 13.2px) !important;
  font-weight: 430 !important;
  line-height: 2 !important;
  letter-spacing: .035em !important;
  text-align: left !important;
}
.setup-page--welcome .welcome-cover__legal-ack {
  min-height: 38px !important;
  min-width: clamp(148px, 19vw, 184px) !important;
  border: 1px solid #181614 !important;
  border-radius: 3px !important;
  background: #1c1916 !important;
  box-shadow: none !important;
  color: #fff !important;
  font-size: 12px !important;
  font-weight: 650 !important;
  letter-spacing: .16em !important;
}
.setup-page--welcome .welcome-cover__legal-ack:disabled {
  border-color: #a6a09a !important;
  background: #a6a09a !important;
  color: #fff !important;
  opacity: 1 !important;
}
.setup-page--welcome .welcome-cover__legal-close {
  position: absolute !important;
  top: 12px !important;
  right: 14px !important;
  left: auto !important;
  z-index: 3 !important;
  color: #3d3935 !important;
}
.welcome-legal-layer-enter-active .welcome-cover__legal-layer,
.welcome-legal-layer-leave-active .welcome-cover__legal-layer {
  transition: transform .34s cubic-bezier(.2, .78, .24, 1), opacity .28s ease !important;
}
.welcome-legal-layer-enter-from .welcome-cover__legal-layer,
.welcome-legal-layer-leave-to .welcome-cover__legal-layer {
  opacity: 0 !important;
  transform: translateY(10px) scale(.992) !important;
}

@media (max-width: 760px) {
  .welcome-cover__legal-backdrop {
    padding: 10px;
  }
  .setup-page--welcome .welcome-cover__legal-backdrop .welcome-cover__legal-layer {
    width: 100% !important;
    max-height: calc(100dvh - 20px) !important;
    padding: clamp(20px, 3.4svh, 27px) clamp(20px, 6vw, 26px) clamp(18px, 3svh, 24px) !important;
  }
  .setup-page--welcome .welcome-cover__legal-layer .welcome-cover__legal-lines {
    padding:
      clamp(15px, 2.5svh, 20px)
      clamp(16px, 4.8vw, 21px)
      clamp(13px, 2.2svh, 18px) !important;
  }
  .setup-page--welcome .welcome-cover__legal-read-note {
    position: static !important;
    right: auto !important;
    top: auto !important;
    transform: none !important;
  }
  .setup-page--welcome .welcome-cover__legal-meta {
    justify-content: space-between !important;
    gap: 10px !important;
  }
  .setup-page--welcome .welcome-cover__legal-layer-kicker,
  .setup-page--welcome .welcome-cover__legal-read-note {
    white-space: nowrap !important;
  }
  .setup-page--welcome .welcome-cover__legal-layer .welcome-cover__legal-lines > p.welcome-cover__legal-line--body {
    min-height: 4em !important;
    font-size: clamp(10.8px, 3vw, 12px) !important;
    line-height: 2 !important;
  }
}

@media (max-height: 560px) {
  .setup-page--welcome .welcome-cover__legal-backdrop .welcome-cover__legal-layer {
    padding-block: 16px !important;
    gap: 7px !important;
  }
  .setup-page--welcome .welcome-cover__legal-layer .welcome-cover__legal-lines > p.welcome-cover__legal-line--body {
    min-height: 3.6em !important;
    font-size: 10.8px !important;
    line-height: 1.8 !important;
  }
  .setup-page--welcome .welcome-cover__legal-ack {
    min-height: 34px !important;
  }
}

/* Welcome frame rhythm: the hero owns the available height and the build tag stays quiet at the bottom. */
.setup-page--welcome {
  grid-template-rows: minmax(0, 1fr) auto !important;
  height: 100% !important;
  min-height: 0 !important;
  max-height: 100% !important;
  padding: 0 !important;
  row-gap: clamp(3px, .65svh, 6px) !important;
  align-content: stretch !important;
}
.setup-page--welcome > .welcome-cover {
  align-self: stretch !important;
  height: auto !important;
  min-height: 0 !important;
  max-height: none !important;
}
.setup-page--welcome > .setup-footer-tag {
  align-self: center !important;
  min-height: 16px !important;
  margin: 0 clamp(9px, 1.2vw, 14px) clamp(3px, .6svh, 6px) !important;
  line-height: 1 !important;
}

@media (min-width: 761px) and (min-height: 621px) {
  .setup-page--welcome .welcome-cover__stage {
    transform: translateY(clamp(-10px, -1svh, -6px));
  }
  .setup-page--welcome .welcome-cover__ribbon {
    min-height: clamp(54px, 7.6svh, 70px) !important;
    padding-top: clamp(5px, .68svh, 8px) !important;
  }
  .setup-page--welcome .welcome-cover__ribbon article {
    min-height: clamp(50px, 6.9svh, 64px) !important;
    padding-top: clamp(5px, .68svh, 8px) !important;
  }
}

@media (max-width: 760px) {
  .setup-page--welcome {
    padding: 8px 8px 0 !important;
  }
}

@media (max-width: 760px) {
  .setup-page--welcome > .welcome-cover {
    grid-template-rows: auto auto auto !important;
    align-content: center !important;
    overflow: hidden !important;
  }
  .setup-page--welcome .welcome-cover__stage {
    flex: 0 0 auto !important;
    gap: clamp(8px, 1.4svh, 11px) !important;
  }
  .setup-page--welcome .welcome-cover__object {
    flex: 0 0 auto !important;
    min-height: 0 !important;
    max-height: none !important;
    gap: 4px !important;
    padding: 7px !important;
    border-radius: 999px 999px 17px 17px !important;
  }
  .setup-page--welcome .welcome-cover__seal {
    width: clamp(48px, 8.2svh, 56px) !important;
    margin: 0 auto 2px !important;
    font-size: clamp(21px, 4svh, 26px) !important;
    box-shadow:
      inset 0 0 0 6px rgba(255, 247, 233, .52),
      0 8px 16px rgba(92, 54, 22, .11) !important;
  }
  .setup-page--welcome .welcome-cover__object dl {
    border-radius: 11px !important;
  }
  .setup-page--welcome .welcome-cover__object div {
    min-height: 17px !important;
    padding: 2px 7px !important;
  }
  .setup-page--welcome .welcome-cover__object dt,
  .setup-page--welcome .welcome-cover__object dd {
    font-size: clamp(8px, 1.3svh, 8.8px) !important;
    line-height: 1.08 !important;
  }
  .setup-page--welcome .welcome-cover__ribbon {
    flex: 0 0 auto !important;
    grid-template-columns: repeat(4, minmax(0, 1fr)) !important;
    overflow-x: hidden !important;
  }
}

@media (min-width: 481px) and (max-width: 760px) {
  .setup-page--welcome .welcome-cover__stage {
    display: grid !important;
    grid-template-columns: minmax(0, 1fr) minmax(138px, .68fr) !important;
    align-items: center !important;
  }
}

@media (max-width: 480px) {
  .setup-page--welcome .welcome-cover__stage {
    display: flex !important;
    flex-direction: column !important;
    align-items: stretch !important;
  }
}

@media (max-width: 640px) {
  .setup-page--welcome > .welcome-cover {
    gap: clamp(5px, 1svh, 7px) !important;
    padding: clamp(7px, 1.45svh, 10px) clamp(9px, 2.3vw, 12px) !important;
  }
  .setup-page--welcome .welcome-cover__topline {
    padding-bottom: 4px !important;
    font-size: 8px !important;
  }
  .setup-page--welcome .welcome-cover__stage {
    gap: 5px !important;
  }
  .setup-page--welcome .welcome-cover__kicker {
    margin-bottom: 4px !important;
    font-size: 8px !important;
  }
  .setup-page--welcome .welcome-cover h2 {
    font-size: clamp(31px, 5.7svh, 34px) !important;
    line-height: 1 !important;
  }
  .setup-page--welcome .welcome-cover__copy > p {
    margin-top: 5px !important;
    font-size: 9.4px !important;
    line-height: 1.4 !important;
  }
  .setup-page--welcome .welcome-cover__promise {
    margin-top: 3px !important;
  }
  .setup-page--welcome .welcome-cover__promise span {
    padding-block: 2px !important;
    font-size: 7.8px !important;
  }
  .setup-page--welcome .welcome-cover__legal {
    margin-top: 4px !important;
    padding-top: 4px !important;
  }
  .setup-page--welcome .welcome-cover__legal-teaser {
    font-size: 9px !important;
  }
  .setup-page--welcome .welcome-cover__object {
    gap: 2px !important;
    padding: 5px !important;
  }
  .setup-page--welcome .welcome-cover__seal {
    width: 44px !important;
    margin-bottom: 0 !important;
    font-size: 20px !important;
    box-shadow:
      inset 0 0 0 5px rgba(255, 247, 233, .52),
      0 6px 13px rgba(92, 54, 22, .1) !important;
  }
  .setup-page--welcome .welcome-cover__object div {
    min-height: 15px !important;
    padding: 1px 6px !important;
  }
  .setup-page--welcome .welcome-cover__object dt,
  .setup-page--welcome .welcome-cover__object dd {
    font-size: 7.8px !important;
  }
  .setup-page--welcome .welcome-cover__ribbon {
    min-height: clamp(58px, 10svh, 70px) !important;
    height: clamp(58px, 10svh, 70px) !important;
    max-height: clamp(58px, 10svh, 70px) !important;
    padding-top: 4px !important;
  }
  .setup-page--welcome .welcome-cover__ribbon article {
    min-height: 52px !important;
    padding: 4px 9px 0 !important;
  }
  .setup-page--welcome .welcome-cover__ribbon strong {
    font-size: 10.5px !important;
  }
  .setup-page--welcome .welcome-cover__ribbon p {
    font-size: 7.6px !important;
    line-height: 1.18 !important;
    -webkit-line-clamp: 1 !important;
  }
}

/* Focused cockpit panel: multiple modules stay open while one complete detail view is shown. */
.console-header__actions {
  display: flex;
  align-items: center;
  justify-content: flex-end;
  gap: 5px !important;
  flex-wrap: nowrap !important;
}

.console-header__icon-action,
.console-header__emergency {
  appearance: none;
  display: inline-flex;
  align-items: center;
  justify-content: center;
  min-width: 0;
  height: 32px;
  padding: 0;
  border: 1px solid rgba(255, 255, 255, .64);
  border-radius: 10px;
  background: rgba(255, 255, 255, .42);
  color: #294954;
  box-shadow: inset 0 1px rgba(255, 255, 255, .68), 0 4px 12px rgba(39, 68, 75, .08);
  backdrop-filter: blur(12px) saturate(1.25);
  -webkit-backdrop-filter: blur(12px) saturate(1.25);
  cursor: pointer;
}

.console-header__icon-action {
  width: 32px;
  flex: 0 0 32px;
}

.console-header__icon-action :deep(.el-icon) { font-size: 15px; }
.console-header__theme-action { gap: 0; }
.console-header__theme-action :deep(.el-icon) { margin-inline: -2px; font-size: 13px; }
.console-header__icon-action[data-spinning='true'] :deep(.el-icon) { animation: headerRefreshSpin .62s linear infinite; }

.console-header__emergency {
  gap: 4px;
  min-width: 60px;
  padding: 0 10px;
  border-color: rgba(220, 90, 96, .3);
  background: linear-gradient(180deg, rgba(255, 255, 255, .42), rgba(220, 90, 96, .16));
  color: #9b2a3b;
  font-size: 11px;
  font-weight: var(--fw-title);
  white-space: nowrap;
}

.console-header__icon-action:hover,
.console-header__emergency:hover:not(:disabled) { transform: translateY(-1px); }
.console-header__icon-action:disabled,
.console-header__emergency:disabled { opacity: .58; cursor: wait; }

@keyframes headerRefreshSpin { to { transform: rotate(360deg); } }

.theme-transition {
  position: fixed;
  inset: 0;
  z-index: 1000;
  display: grid;
  place-items: center;
  overflow: hidden;
  pointer-events: auto;
  contain: strict;
}

.theme-transition__wash {
  position: absolute;
  width: 180vmax;
  height: 180vmax;
  border-radius: 50%;
  background: #08181e;
  transform: scale(.02);
  will-change: transform;
  animation: themeWashCover .72s cubic-bezier(.22, .72, .18, 1) both;
}

.theme-transition[data-target='light'] .theme-transition__wash { background: #eff8f7; }

.theme-transition__symbol {
  position: relative;
  z-index: 1;
  display: inline-flex;
  align-items: center;
  justify-content: center;
  gap: 0;
  width: 96px;
  height: 96px;
  border: 1px solid rgba(255, 255, 255, .3);
  border-radius: 50%;
  background: rgba(255, 255, 255, .12);
  color: #f4fffd;
  box-shadow: inset 0 1px rgba(255, 255, 255, .28), 0 18px 50px rgba(0, 0, 0, .18);
  backdrop-filter: blur(18px) saturate(1.3);
  -webkit-backdrop-filter: blur(18px) saturate(1.3);
  will-change: transform, opacity;
  animation: themeSymbolReveal .72s cubic-bezier(.2, .72, .2, 1) both;
}

.theme-transition[data-target='light'] .theme-transition__symbol {
  border-color: rgba(23, 49, 59, .12);
  background: rgba(255, 255, 255, .38);
  color: #17313b;
  box-shadow: inset 0 1px rgba(255, 255, 255, .72), 0 18px 50px rgba(39, 68, 75, .14);
}

.theme-transition__symbol :deep(.el-icon) { margin-inline: -5px; font-size: 42px; }

@keyframes themeWashCover {
  0% { transform: scale(.02); }
  58%, 100% { transform: scale(1); }
}

@keyframes themeSymbolReveal {
  0% { opacity: 0; transform: scale(.7) rotate(-12deg); }
  34%, 68% { opacity: 1; transform: scale(1) rotate(0); }
  100% { opacity: 0; transform: scale(1.08); }
}

@media (prefers-reduced-motion: reduce) {
  .theme-transition__wash,
  .theme-transition__symbol,
  .console-header__icon-action[data-spinning='true'] :deep(.el-icon) { animation-duration: .01ms !important; }
}

.flow-dashboard {
  grid-template-columns: minmax(150px, .86fr) repeat(2, minmax(180px, .9fr)) minmax(92px, .44fr) minmax(118px, auto) !important;
  gap: 4px !important;
  padding: 4px !important;
  border-radius: 18px !important;
  overflow-x: hidden !important;
  overflow-y: hidden !important;
}

.flow-dashboard__now,
.flow-dashboard__tile,
.flow-dashboard__actions {
  min-height: 54px !important;
}

.flow-dashboard__now {
  gap: 6px !important;
  padding: 4px 7px !important;
  border-radius: 14px !important;
}

.flow-dashboard__tile {
  grid-template-rows: 9px minmax(0, 1fr) auto !important;
  gap: 2px !important;
  min-height: 54px !important;
  padding: 4px 6px !important;
  border-radius: 14px !important;
}

.flow-dashboard__battery-pair { gap: 4px !important; }

.flow-dashboard__battery-item {
  grid-template-columns: minmax(24px, .72fr) 28px minmax(30px, .6fr) !important;
  gap: 3px !important;
  min-height: 33px !important;
  padding: 2px 4px !important;
  border-radius: 9px !important;
}

.flow-dashboard__battery-item small,
.flow-dashboard__battery-item em {
  display: flex !important;
  font-size: 9px !important;
}

.flow-dashboard__battery-item i {
  width: 28px !important;
  min-height: 31px !important;
  border-radius: 7px !important;
}

.flow-dashboard__battery-item i::before {
  left: 8px !important;
  width: 10px !important;
}

.flow-dashboard__battery-item b {
  left: 2px !important;
  right: 2px !important;
  bottom: 2px !important;
  max-height: calc(100% - 4px);
}

.flow-dashboard__device-micro { display: none; }

.flow-dashboard__safety-values {
  display: flex !important;
  align-items: center;
  gap: 5px;
  overflow: visible !important;
}

.flow-dashboard__safety-values i {
  color: inherit;
  font: inherit;
  font-style: normal;
  white-space: nowrap;
}

.flow-panel[data-panel='stack'][data-view='focus'] .flow-panel__dock {
  position: relative;
  z-index: 4;
  display: grid;
  grid-template-columns: minmax(150px, .86fr) repeat(2, minmax(180px, .9fr)) minmax(92px, .44fr) minmax(118px, auto);
  grid-template-rows: 54px;
  align-items: stretch;
  gap: 4px;
  width: 100%;
}

.flow-panel[data-panel='stack'][data-view='focus'] .flow-panel__dock-item {
  position: relative;
  display: block;
  min-width: 0;
  height: 54px;
  overflow: hidden;
  border: 1px solid rgba(255, 255, 255, .32);
  border-radius: 14px;
  background: linear-gradient(180deg, rgba(255, 255, 255, .3), rgba(255, 255, 255, .14));
  box-shadow: inset 0 1px rgba(255, 255, 255, .58), inset 0 -1px rgba(60, 96, 108, .07);
  backdrop-filter: blur(10px) saturate(1.24);
  -webkit-backdrop-filter: blur(10px) saturate(1.24);
}

.flow-panel[data-panel='stack'][data-view='focus'] .flow-panel__dock-item[data-slot='device'] { grid-column: 1; }
.flow-panel[data-panel='stack'][data-view='focus'] .flow-panel__dock-item[data-slot='output'] { grid-column: 2; }
.flow-panel[data-panel='stack'][data-view='focus'] .flow-panel__dock-item[data-slot='sensor'] { grid-column: 3; }
.flow-panel[data-panel='stack'][data-view='focus'] .flow-panel__dock-item[data-slot='safety'] { grid-column: 4; }
.flow-panel[data-panel='stack'][data-view='focus'] .flow-panel__dock-item[data-slot='bridge'],
.flow-panel[data-panel='stack'][data-view='focus'] .flow-panel__dock-item[data-slot='commands'] {
  grid-column: 5;
  grid-row: 1;
  width: calc(50% - 2px);
}
.flow-panel[data-panel='stack'][data-view='focus'] .flow-panel__dock-item[data-slot='bridge'] { justify-self: start; }
.flow-panel[data-panel='stack'][data-view='focus'] .flow-panel__dock-item[data-slot='commands'] { justify-self: end; }

.flow-panel[data-panel='stack'][data-view='focus'] .flow-panel__dock-item[data-active='true'] {
  border-color: rgba(45, 140, 255, .34);
  background: linear-gradient(180deg, rgba(255, 255, 255, .34), rgba(45, 140, 255, .14));
  box-shadow: inset 0 1px rgba(255, 255, 255, .68), 0 5px 14px rgba(45, 140, 255, .1);
}

.flow-panel[data-panel='stack'][data-view='focus'] .flow-panel__dock-main,
.flow-panel[data-panel='stack'][data-view='focus'] .flow-panel__dock-close {
  appearance: none;
  border: 0;
  background: transparent;
  color: var(--ink);
  font: inherit;
  cursor: pointer;
}

.flow-panel[data-panel='stack'][data-view='focus'] .flow-panel__dock-main {
  display: grid;
  grid-template-columns: auto minmax(0, 1fr) auto;
  grid-template-areas:
    "label label arrow"
    "summary summary summary";
  align-content: center;
  gap: 3px 5px;
  width: 100%;
  height: 100%;
  padding: 6px 22px 6px 7px;
  text-align: left;
}

.flow-panel[data-panel='stack'][data-view='focus'] .flow-panel__dock-main span {
  grid-area: label;
  color: var(--accent);
  font-size: 8px;
  font-weight: var(--fw-title);
  line-height: 1;
  white-space: nowrap;
}

.flow-panel[data-panel='stack'][data-view='focus'] .flow-panel__dock-main strong {
  grid-area: summary;
  min-width: 0;
  overflow: hidden;
  color: var(--ink);
  font-size: 10px;
  font-weight: var(--fw-title);
  line-height: 1.1;
  text-overflow: ellipsis;
  white-space: nowrap;
  font-variant-numeric: tabular-nums;
}

.flow-panel[data-panel='stack'][data-view='focus'] .flow-panel__dock-main i {
  grid-area: arrow;
  color: var(--muted);
  font-size: 15px;
  font-style: normal;
  line-height: .7;
}

.flow-panel[data-panel='stack'][data-view='focus'] .flow-panel__dock-close {
  position: absolute;
  top: 3px;
  right: 3px;
  z-index: 2;
  display: grid;
  place-items: center;
  width: 17px;
  height: 17px;
  padding: 0;
  border-radius: 50%;
  color: color-mix(in srgb, var(--muted) 72%, transparent);
  font-size: 11px;
  line-height: 1;
  opacity: 0;
  pointer-events: none;
}

.flow-panel[data-panel='stack'][data-view='focus'] .flow-panel__dock-item:hover .flow-panel__dock-close,
.flow-panel[data-panel='stack'][data-view='focus'] .flow-panel__dock-item[data-active='true'] .flow-panel__dock-close {
  opacity: 1;
  pointer-events: auto;
}

.flow-panel[data-panel='stack'][data-view='focus'] .flow-panel__dock-close:hover,
.flow-panel[data-panel='stack'][data-view='focus'] .flow-panel__dock-main:hover i { color: var(--accent); }

.flow-panel[data-panel='stack'][data-view='focus'] {
  position: sticky !important;
  top: var(--flow-panel-sticky-top, 104px) !important;
  display: block !important;
  width: 100% !important;
  max-width: 100% !important;
  min-height: 0 !important;
  max-height: none !important;
  margin: -8px 0 10px !important;
  padding: 4px !important;
  overflow: hidden !important;
}

.flow-panel[data-panel='stack'][data-view='focus'][data-detail='true'] .flow-panel__dock {
  margin-bottom: 4px;
}

.flow-panel[data-panel='stack'][data-view='focus'] .flow-panel__pane,
.flow-panel[data-panel='stack'][data-view='focus'][data-count='1'] .flow-panel__pane {
  position: relative !important;
  z-index: 3 !important;
  display: block !important;
  flex: none !important;
  width: 100% !important;
  max-width: none !important;
  min-height: 0 !important;
  max-height: none !important;
  padding: 6px 7px 7px !important;
  overflow: visible !important;
  scroll-snap-align: none !important;
}

.flow-panel[data-panel='stack'][data-view='focus'] .flow-panel__head,
.flow-panel[data-panel='stack'][data-view='focus'][data-count='1'] .flow-panel__head {
  position: relative !important;
  top: auto !important;
  display: grid !important;
  grid-template-columns: auto minmax(120px, auto) minmax(0, 1fr) 24px !important;
  grid-template-areas: "label title meta close" !important;
  align-items: center !important;
  gap: 6px !important;
  width: 100% !important;
  height: auto !important;
  min-height: 24px !important;
  max-height: none !important;
  margin: 0 0 4px !important;
  padding: 0 1px 4px !important;
  overflow: visible !important;
  border-bottom: 1px solid rgba(255, 255, 255, .2) !important;
  background: transparent !important;
  backdrop-filter: none !important;
  -webkit-backdrop-filter: none !important;
}

.flow-panel[data-panel='stack'][data-view='focus'] .flow-panel__head span,
.flow-panel[data-panel='stack'][data-view='focus'] .flow-panel__head strong,
.flow-panel[data-panel='stack'][data-view='focus'] .flow-panel__head em {
  display: block !important;
  width: auto !important;
  min-width: 0 !important;
  max-width: none !important;
  height: auto !important;
  overflow: visible !important;
  text-overflow: clip !important;
  overflow-wrap: normal !important;
}

.flow-panel[data-panel='stack'][data-view='focus'] .flow-panel__head span {
  grid-area: label;
  font-size: 9px !important;
  line-height: 1.15 !important;
  white-space: nowrap !important;
}

.flow-panel[data-panel='stack'][data-view='focus'] .flow-panel__head strong {
  grid-area: title;
  font-size: 12px !important;
  line-height: 1.25 !important;
  white-space: nowrap !important;
}

.flow-panel[data-panel='stack'][data-view='focus'] .flow-panel__head em {
  grid-area: meta;
  color: var(--muted);
  font-size: 9.5px !important;
  line-height: 1.2 !important;
  text-align: right;
  white-space: nowrap !important;
}

.flow-panel[data-panel='stack'][data-view='focus'] .flow-panel__head .flow-panel__close {
  grid-area: close;
  align-self: center;
  width: 22px;
  height: 22px;
  min-width: 22px;
  min-height: 22px;
  font-size: 14px;
}

.flow-panel[data-panel='stack'][data-view='focus'] .flow-panel__device {
  display: grid !important;
  grid-template-columns: minmax(140px, 1fr) minmax(130px, .9fr) minmax(112px, .78fr) minmax(210px, 1.25fr) minmax(150px, .72fr) !important;
  gap: 4px !important;
}

.flow-panel[data-panel='stack'][data-view='focus'] .flow-panel__device-card,
.flow-panel[data-panel='stack'][data-view='focus'] .flow-panel__device-picker,
.flow-panel[data-panel='stack'][data-view='focus'] .flow-panel__device-actions,
.flow-panel[data-panel='stack'][data-view='focus'] .flow-panel__device-empty {
  padding: 6px !important;
  border-radius: 10px !important;
}

.flow-panel[data-panel='stack'][data-view='focus'] .flow-panel__device-picker {
  grid-column: auto;
}

.flow-panel[data-panel='stack'][data-view='focus'] .flow-panel__device-actions {
  display: grid !important;
  grid-template-columns: repeat(2, minmax(0, 1fr));
  align-content: center;
  gap: 5px;
}

.flow-panel[data-panel='stack'][data-view='focus'] .flow-panel__bridge-facts {
  display: grid !important;
  grid-template-columns: repeat(4, minmax(0, 1fr)) !important;
  gap: 4px !important;
}

.flow-panel[data-panel='stack'][data-view='focus'] .flow-panel__bridge {
  display: grid !important;
  grid-template-columns: minmax(0, 1.08fr) minmax(270px, .92fr) !important;
  grid-template-areas:
    "facts model"
    "actions model"
    "progress model"
    "hint model" !important;
  align-items: start;
  gap: 4px 6px !important;
}

.flow-panel[data-panel='stack'][data-view='focus'] .flow-panel__bridge-facts { grid-area: facts; }
.flow-panel[data-panel='stack'][data-view='focus'] .flow-panel__bridge-actions { grid-area: actions; }
.flow-panel[data-panel='stack'][data-view='focus'] .flow-panel__install-progress { grid-area: progress; }
.flow-panel[data-panel='stack'][data-view='focus'] .flow-panel__bridge-hint { grid-area: hint; margin: 0 !important; }
.flow-panel[data-panel='stack'][data-view='focus'] .flow-panel__model { grid-area: model; margin: 0 !important; }

.flow-panel[data-panel='stack'][data-view='focus'] .flow-panel__bridge-actions {
  display: grid !important;
  grid-template-columns: repeat(4, minmax(0, 1fr)) !important;
  gap: 4px !important;
  margin-top: 3px !important;
}

.flow-panel[data-panel='stack'][data-view='focus'] .flow-panel__bridge-actions :deep(.flow-panel__bridge-primary) {
  grid-column: span 2;
}

.flow-panel[data-panel='stack'][data-view='focus'] .flow-panel__bridge-hint,
.flow-panel[data-panel='stack'][data-view='focus'] .flow-panel__model-actions span,
.flow-panel[data-panel='stack'][data-view='focus'] .ceiling-drop__note {
  display: block !important;
  white-space: normal !important;
  overflow: visible !important;
  text-overflow: clip !important;
}

.flow-panel[data-panel='stack'][data-view='focus'] .flow-panel__model,
.flow-panel[data-panel='stack'][data-view='focus'] .flow-panel__play-runner,
.flow-panel[data-panel='stack'][data-view='focus'] .flow-panel__calibration,
.flow-panel[data-panel='stack'][data-view='focus'] .flow-panel__sensor-actions {
  display: block !important;
  max-height: none !important;
  overflow: visible !important;
}

.flow-panel[data-panel='stack'][data-view='focus'] .model-candidates--panel {
  display: flex !important;
  flex-wrap: wrap !important;
  max-height: none !important;
  overflow: visible !important;
}

.flow-panel[data-panel='stack'][data-view='focus'] .flow-panel__battery-grid,
.flow-panel[data-panel='stack'][data-view='focus'] .flow-panel__battery-grid--output {
  display: grid !important;
  grid-template-columns: repeat(2, minmax(0, 1fr)) minmax(150px, .72fr) !important;
  align-items: stretch !important;
  gap: 4px !important;
}

.flow-panel[data-panel='stack'][data-view='focus'] .sensor-battery-card--panel {
  display: grid !important;
  grid-template-columns: 50px minmax(0, 1fr) !important;
  min-height: 64px !important;
  gap: 5px !important;
  padding: 4px 6px !important;
}

.flow-panel[data-panel='stack'][data-view='focus'] .flow-panel__sensor-console {
  display: grid;
  grid-template-columns: repeat(2, minmax(0, 1fr));
  gap: 4px;
}

.flow-panel[data-panel='stack'][data-view='focus'] .flow-panel__sensor-channel {
  display: grid !important;
  grid-template-columns: 48px minmax(0, 1fr) !important;
  align-items: stretch;
  gap: 7px !important;
  min-width: 0;
  min-height: 82px;
  margin: 0;
  padding: 4px 5px !important;
}

.flow-panel[data-panel='stack'][data-view='focus'] .flow-panel__sensor-channel-body {
  display: grid;
  grid-template-rows: auto 10px auto;
  align-content: space-between;
  gap: 3px;
  min-width: 0;
}

.flow-panel[data-panel='stack'][data-view='focus'] .flow-panel__sensor-channel .sensor-battery-card__gauge {
  display: block !important;
  align-self: center;
  width: 46px !important;
  height: 68px !important;
}

.flow-panel[data-panel='stack'][data-view='focus'] .flow-panel__sensor-channel .sensor-battery-card__shell {
  width: 35px !important;
  height: 59px !important;
}

.flow-panel[data-panel='stack'][data-view='focus'] .flow-panel__sensor-channel .sensor-scale__heading {
  gap: 1px;
}

.flow-panel[data-panel='stack'][data-view='focus'] .flow-panel__sensor-channel .sensor-scale__heading small {
  overflow: hidden;
  font-size: 9px;
  line-height: 1.2;
  text-overflow: ellipsis;
  white-space: nowrap;
}

.flow-panel[data-panel='stack'][data-view='focus'] .flow-panel__sensor-channel .sensor-scale__pill {
  padding: 3px 6px;
  font-size: 10px;
}

.flow-panel[data-panel='stack'][data-view='focus'] .flow-panel__sensor-channel .sensor-scale__quick--panel {
  grid-template-columns: repeat(4, minmax(0, 1fr)) !important;
  gap: 3px !important;
}

.flow-panel[data-panel='stack'][data-view='focus'] .flow-panel__sensor-channel .sensor-scale__preset--panel {
  min-width: 0 !important;
  min-height: 20px !important;
  padding: 0 3px !important;
  font-size: 9px !important;
}

.flow-panel[data-panel='stack'][data-view='focus'] .flow-panel__sensor-trend {
  grid-column: 1 / -1;
  display: grid;
  grid-template-columns: auto auto minmax(0, 1fr) minmax(180px, .7fr);
  align-items: center;
  gap: 7px;
  min-height: 27px;
  padding: 2px 6px;
  border: 1px solid rgba(255, 255, 255, .28);
  border-radius: 9px;
  background: rgba(255, 255, 255, .16);
  box-shadow: inset 0 1px rgba(255, 255, 255, .38);
}

.flow-panel[data-panel='stack'][data-view='focus'] .flow-panel__sensor-trend span,
.flow-panel[data-panel='stack'][data-view='focus'] .flow-panel__sensor-trend strong,
.flow-panel[data-panel='stack'][data-view='focus'] .flow-panel__sensor-trend em {
  min-width: 0;
  font-size: 9px;
  font-style: normal;
  line-height: 1.2;
  white-space: nowrap;
}

.flow-panel[data-panel='stack'][data-view='focus'] .flow-panel__sensor-trend span { color: var(--accent); font-weight: var(--fw-title); }
.flow-panel[data-panel='stack'][data-view='focus'] .flow-panel__sensor-trend em { overflow: hidden; color: var(--muted); text-overflow: ellipsis; }
.flow-panel[data-panel='stack'][data-view='focus'] .flow-panel__sensor-trend .sensor-rail__spark { width: 100%; height: 20px; }

.flow-panel[data-panel='stack'][data-view='focus'] .sensor-battery-card__gauge {
  display: block !important;
  width: 48px !important;
  height: 64px !important;
}

.flow-panel[data-panel='stack'][data-view='focus'] .sensor-battery-card__shell {
  width: 36px !important;
  height: 56px !important;
}

.flow-panel[data-panel='stack'][data-view='focus'] .sensor-battery-card__copy em,
.flow-panel[data-panel='stack'][data-view='focus'] .flow-panel__status em,
.flow-panel[data-panel='stack'][data-view='focus'] .flow-panel__calibration-head span:nth-child(2) {
  display: block !important;
  white-space: normal !important;
  overflow: visible !important;
  text-overflow: clip !important;
}

.flow-panel[data-panel='stack'][data-view='focus'] .flow-panel__status {
  display: flex !important;
}

.flow-panel[data-panel='stack'][data-view='focus'] .sensor-rail__tempo--panel {
  display: grid !important;
}

.flow-panel[data-panel='stack'][data-view='focus'] .sensor-rail__scale-body--panel {
  display: grid !important;
  grid-template-columns: repeat(2, minmax(0, 1fr)) !important;
  gap: 6px !important;
  width: 100% !important;
  max-height: none !important;
  overflow: visible !important;
}

.flow-panel[data-panel='stack'][data-view='focus'] .sensor-scale {
  width: auto !important;
  min-width: 0 !important;
  max-height: none !important;
  overflow: visible !important;
}

.flow-panel[data-panel='stack'][data-view='focus'] .sensor-scale__quick--panel {
  display: grid !important;
  grid-template-columns: repeat(4, minmax(0, 1fr)) !important;
}

.flow-panel[data-panel='stack'][data-view='focus'] .ceiling-drop--panel {
  display: grid !important;
  grid-template-columns: repeat(2, minmax(0, 1fr)) !important;
  gap: 7px !important;
  max-height: none !important;
  overflow: visible !important;
}

.flow-panel[data-panel='stack'][data-view='focus'] .ceiling-drop__col {
  display: flex !important;
  min-width: 0 !important;
}

.flow-panel[data-panel='stack'][data-view='focus'] .ceiling-drop__col--nums {
  display: grid !important;
  grid-column: 1 / -1;
  grid-template-columns: repeat(4, minmax(0, 1fr));
  align-items: end;
  gap: 6px;
}

.flow-panel[data-panel='stack'][data-view='focus'] .ceiling-drop__note {
  grid-column: 1 / -1;
  margin: 0;
}

.flow-panel[data-panel='stack'][data-view='focus'] .flow-panel__command-list {
  display: flex !important;
  gap: 2px !important;
  max-height: none !important;
  overflow: visible !important;
}

.flow-panel[data-panel='stack'][data-view='focus'] .command-row__action,
.flow-panel[data-panel='stack'][data-view='focus'] .command-row__route,
.flow-panel[data-panel='stack'][data-view='focus'] .command-row__param {
  overflow: visible !important;
  text-overflow: clip !important;
}

@media (min-width: 721px) {
  .flow-panel[data-panel='stack'][data-view='focus'] .command-row {
    grid-template-columns: 52px 46px 62px minmax(86px, 1fr) minmax(90px, 1.15fr) 40px !important;
    grid-template-areas: "time source route action param status" !important;
    align-items: center !important;
    min-height: 24px !important;
    gap: 4px !important;
    padding: 3px 5px !important;
    font-size: 9px !important;
    line-height: 1.1 !important;
  }

  .flow-panel[data-panel='stack'][data-view='focus'] .flow-panel__command-grid {
    gap: 4px !important;
    margin-bottom: 4px !important;
    padding: 4px !important;
  }

  .flow-panel[data-panel='stack'][data-view='focus'] .flow-panel__command-grid span {
    min-height: 24px;
    padding: 3px 6px !important;
  }

  .flow-panel[data-panel='stack'][data-view='focus'] .command-row__action,
  .flow-panel[data-panel='stack'][data-view='focus'] .command-row__route,
  .flow-panel[data-panel='stack'][data-view='focus'] .command-row__param {
    min-width: 0 !important;
    white-space: nowrap !important;
  }
}

@media (max-width: 720px) {
  .console-header__actions { gap: 3px !important; }
  .console-header__actions :deep(.el-tag) {
    max-width: 62px;
    padding-inline: 7px;
    overflow: hidden;
    font-size: 10px;
    text-overflow: ellipsis;
    white-space: nowrap;
  }
  .console-header__icon-action {
    width: 29px;
    height: 29px;
    flex-basis: 29px;
    border-radius: 9px;
  }
  .console-header__emergency {
    min-width: 54px;
    height: 29px;
    padding-inline: 8px;
  }

  .flow-dashboard {
    display: grid !important;
    grid-template-columns: minmax(82px, 1.18fr) repeat(2, minmax(69px, .95fr)) minmax(48px, .66fr) minmax(52px, .72fr) !important;
    grid-template-rows: 56px !important;
    align-items: stretch !important;
    gap: 3px !important;
    padding: 4px !important;
    overflow-x: hidden !important;
    overflow-y: hidden !important;
  }

  .flow-dashboard__now {
    grid-column: 1;
    grid-row: 1;
    display: grid !important;
    grid-template-columns: 8px minmax(0, 1fr);
    grid-template-rows: minmax(0, 1fr) 18px;
    gap: 1px 4px !important;
    min-height: 56px !important;
    padding: 4px 5px !important;
    border-radius: 12px !important;
  }

  .flow-dashboard__pulse {
    grid-column: 1;
    grid-row: 1 / 3;
    align-self: center;
    width: 7px;
    height: 7px;
  }

  .flow-dashboard__copy {
    grid-column: 2;
    grid-row: 1;
    justify-content: center;
  }

  .flow-dashboard__copy strong {
    font-size: 9.5px !important;
    line-height: 1 !important;
  }

  .flow-dashboard__copy em {
    display: none !important;
  }

  .flow-dashboard__device-pill {
    grid-column: 2;
    grid-row: 2;
    justify-self: stretch;
    width: 100% !important;
    min-width: 0 !important;
    max-width: none !important;
    margin-left: 0 !important;
    min-height: 17px !important;
    padding: 0 3px !important;
    border-radius: 6px !important;
    font-size: 7.5px !important;
    line-height: 1 !important;
  }

  .flow-dashboard__device-full { display: none; }
  .flow-dashboard__device-micro {
    display: block;
    overflow: hidden;
    text-overflow: ellipsis;
    white-space: nowrap;
  }

  .flow-dashboard__actions {
    grid-column: 5;
    grid-row: 1;
    display: grid !important;
    grid-template-columns: 1fr;
    grid-template-rows: repeat(2, minmax(0, 1fr));
    align-content: stretch !important;
    min-height: 56px !important;
    gap: 2px !important;
    padding: 0 !important;
  }

  .flow-dashboard__ghost,
  .flow-dashboard__stop {
    width: 100%;
    min-width: 0 !important;
    min-height: 0 !important;
    padding-inline: 1px !important;
    border-radius: 7px !important;
    font-size: 8px !important;
    line-height: 1 !important;
  }

  .flow-dashboard__tile {
    grid-row: 1;
    display: block !important;
    min-width: 0 !important;
    min-height: 56px !important;
    padding: 3px !important;
    border-radius: 12px !important;
  }

  .flow-dashboard__tile--bars {
    grid-column: 2;
  }

  .flow-dashboard__tile--sensor {
    grid-column: 3;
  }

  .flow-dashboard > .flow-dashboard__tile:not(.flow-dashboard__tile--bars):not(.flow-dashboard__tile--sensor) {
    grid-column: 4;
  }

  .flow-dashboard__tile > span {
    position: absolute;
    top: 2px;
    left: 50%;
    z-index: 2;
    padding: 0 3px;
    border-radius: 999px;
    background: rgba(255, 255, 255, .48);
    font-size: 6.5px !important;
    line-height: 1 !important;
    transform: translateX(-50%);
  }

  .flow-dashboard__tile-summary,
  .flow-dashboard__tile > em { display: none !important; }

  .flow-dashboard__battery-pair {
    height: 100%;
    gap: 2px !important;
    padding-top: 7px;
  }

  .flow-dashboard__battery-item {
    grid-template-columns: 1fr !important;
    grid-template-rows: 7px minmax(26px, 1fr) 8px !important;
    justify-items: center;
    gap: 1px !important;
    min-width: 0 !important;
    min-height: 0 !important;
    padding: 1px !important;
    border-radius: 6px !important;
  }

  .flow-dashboard__battery-item small {
    grid-column: 1;
    grid-row: 1;
    justify-content: center;
    width: 100%;
    overflow: hidden;
    font-size: 7px !important;
  }

  .flow-dashboard__battery-item em {
    display: flex !important;
    grid-column: 1;
    grid-row: 3;
    justify-content: center;
    width: 100%;
    overflow: visible !important;
    font-size: 7px !important;
    line-height: 1 !important;
  }

  .flow-dashboard__battery-item i {
    grid-column: 1;
    grid-row: 2;
    width: 22px !important;
    height: 100% !important;
    min-height: 26px !important;
    border-radius: 5px !important;
  }

  .flow-dashboard__battery-item i::before {
    left: 6px !important;
    top: 1px;
    width: 5px !important;
    height: 2px;
  }

  .flow-dashboard__battery-item b {
    left: 2px !important;
    right: 2px !important;
    bottom: 2px !important;
  }

  .flow-dashboard__safety-values {
    display: grid !important;
    align-content: center;
    gap: 2px;
    font-size: 8px !important;
    line-height: 1 !important;
  }

  .flow-dashboard__safety-values i {
    display: block;
    text-align: center;
  }

  .flow-dashboard__tile:nth-of-type(3) {
    display: flex !important;
    align-items: center;
    justify-content: center;
    padding-top: 9px !important;
  }

  .flow-panel[data-panel='stack'][data-view='focus'] .flow-panel__dock {
    grid-template-columns: minmax(82px, 1.18fr) repeat(2, minmax(69px, .95fr)) minmax(48px, .66fr) minmax(52px, .72fr);
    grid-template-rows: 56px;
    gap: 3px;
  }

  .flow-panel[data-panel='stack'][data-view='focus'] .flow-panel__dock-item {
    height: 56px;
    border-radius: 12px;
  }

  .flow-panel[data-panel='stack'][data-view='focus'] .flow-panel__dock-item[data-slot='bridge'],
  .flow-panel[data-panel='stack'][data-view='focus'] .flow-panel__dock-item[data-slot='commands'] {
    width: 100%;
    height: calc(50% - 1px);
    justify-self: stretch;
  }

  .flow-panel[data-panel='stack'][data-view='focus'] .flow-panel__dock-item[data-slot='bridge'] { align-self: start; }
  .flow-panel[data-panel='stack'][data-view='focus'] .flow-panel__dock-item[data-slot='commands'] { align-self: end; }

  .flow-panel[data-panel='stack'][data-view='focus'] .flow-panel__dock-main {
    gap: 1px;
    padding: 5px 16px 4px 4px;
  }

  .flow-panel[data-panel='stack'][data-view='focus'] .flow-panel__dock-main span { font-size: 7px; }
  .flow-panel[data-panel='stack'][data-view='focus'] .flow-panel__dock-main strong { font-size: 7.5px; }
  .flow-panel[data-panel='stack'][data-view='focus'] .flow-panel__dock-main i { display: none; }
  .flow-panel[data-panel='stack'][data-view='focus'] .flow-panel__dock-close {
    top: 2px;
    right: 2px;
    width: 13px;
    height: 13px;
    font-size: 9px;
  }

  .flow-panel[data-panel='stack'][data-view='focus'] .flow-panel__dock-item[data-slot='bridge'] .flow-panel__dock-main,
  .flow-panel[data-panel='stack'][data-view='focus'] .flow-panel__dock-item[data-slot='commands'] .flow-panel__dock-main {
    display: flex;
    align-items: center;
    gap: 2px;
    padding: 2px 13px 2px 3px;
  }

  .flow-panel[data-panel='stack'][data-view='focus'] .flow-panel__dock-item[data-slot='bridge'] .flow-panel__dock-main strong,
  .flow-panel[data-panel='stack'][data-view='focus'] .flow-panel__dock-item[data-slot='commands'] .flow-panel__dock-main strong {
    flex: 1 1 auto;
  }

  .flow-panel[data-panel='stack'][data-view='focus'] {
    top: var(--flow-panel-sticky-top, 104px) !important;
    width: 100% !important;
    max-width: 100% !important;
    margin-inline: 0 !important;
    padding: 4px !important;
  }

  .flow-panel[data-panel='stack'][data-view='focus'] .flow-panel__pane {
    padding: 5px 6px 6px !important;
  }

  .flow-panel[data-panel='stack'][data-view='focus'] .flow-panel__head,
  .flow-panel[data-panel='stack'][data-view='focus'][data-count='1'] .flow-panel__head {
    grid-template-columns: auto minmax(0, 1fr) minmax(48px, auto) 20px !important;
    grid-template-areas: "label title meta close" !important;
    gap: 3px !important;
    min-height: 22px !important;
    margin-bottom: 3px !important;
    padding-bottom: 3px !important;
  }

  .flow-panel[data-panel='stack'][data-view='focus'] .flow-panel__head em {
    overflow: hidden !important;
    font-size: 8px !important;
    text-align: right;
    text-overflow: ellipsis !important;
  }

  .flow-panel[data-panel='stack'][data-view='focus'] .flow-panel__head span {
    font-size: 8px !important;
  }

  .flow-panel[data-panel='stack'][data-view='focus'] .flow-panel__head strong {
    overflow: hidden !important;
    font-size: 10px !important;
    text-overflow: ellipsis !important;
  }

  .flow-panel[data-panel='stack'][data-view='focus'] .flow-panel__bridge {
    grid-template-columns: 1fr !important;
    grid-template-areas:
      "facts"
      "actions"
      "progress"
      "hint"
      "model" !important;
  }

  .flow-panel[data-panel='stack'][data-view='focus'] .flow-panel__bridge-actions {
    grid-template-columns: repeat(3, minmax(0, 1fr)) !important;
  }

  .flow-panel[data-panel='stack'][data-view='focus'] .flow-panel__bridge-actions :deep(.el-button) {
    min-height: 26px !important;
    padding-inline: 3px !important;
    font-size: 8.5px !important;
  }

  .flow-panel[data-panel='stack'][data-view='focus'] .flow-panel__subhead,
  .flow-panel[data-panel='stack'][data-view='focus'] .flow-panel__model-actions,
  .flow-panel[data-panel='stack'][data-view='focus'] .model-summary--panel {
    align-items: center !important;
    flex-direction: row !important;
  }

  .flow-panel[data-panel='stack'][data-view='focus'] .flow-panel__model {
    gap: 4px !important;
    padding: 5px !important;
  }

  .flow-panel[data-panel='stack'][data-view='focus'] .flow-panel__subhead {
    min-height: 20px;
  }

  .flow-panel[data-panel='stack'][data-view='focus'] .model-summary--panel {
    gap: 4px !important;
    min-height: 0;
    padding: 4px !important;
  }

  .flow-panel[data-panel='stack'][data-view='focus'] .model-summary__main em,
  .flow-panel[data-panel='stack'][data-view='focus'] .flow-panel__model-actions span,
  .flow-panel[data-panel='stack'][data-view='focus'] .flow-panel__device-picker em {
    white-space: normal !important;
    overflow: visible !important;
    text-overflow: clip !important;
  }

  .flow-panel[data-panel='stack'][data-view='focus'] .flow-panel__device,
  .flow-panel[data-panel='stack'][data-view='focus'] .flow-panel__bridge-facts,
  .flow-panel[data-panel='stack'][data-view='focus'] .flow-panel__bridge-actions {
    grid-template-columns: repeat(2, minmax(0, 1fr)) !important;
  }

  .flow-panel[data-panel='stack'][data-view='focus'] .flow-panel__device-picker {
    grid-column: 1 / -1;
  }

  .flow-panel[data-panel='stack'][data-view='focus'] .flow-panel__battery-grid,
  .flow-panel[data-panel='stack'][data-view='focus'] .flow-panel__battery-grid--output,
  .flow-panel[data-panel='stack'][data-view='focus'][data-count='1'] .flow-panel__pane[data-panel='sensor'] .flow-panel__battery-grid {
    grid-template-columns: repeat(2, minmax(0, 1fr)) !important;
  }

  .flow-panel[data-panel='stack'][data-view='focus'] .flow-panel__status,
  .flow-panel[data-panel='stack'][data-view='focus'] .sensor-rail__tempo--panel,
  .flow-panel[data-panel='stack'][data-view='focus'][data-count='1'] .flow-panel__pane[data-panel='sensor'] .sensor-rail__tempo--panel {
    grid-column: 1 / -1;
  }

  .flow-panel[data-panel='stack'][data-view='focus'] .sensor-rail__scale-body--panel {
    grid-template-columns: 1fr !important;
  }

  .flow-panel[data-panel='stack'][data-view='focus'] .flow-panel__sensor-console {
    grid-template-columns: repeat(2, minmax(0, 1fr));
    gap: 4px;
  }

  .flow-panel[data-panel='stack'][data-view='focus'] .flow-panel__sensor-channel {
    grid-template-columns: 34px minmax(0, 1fr) !important;
    gap: 4px !important;
    min-height: 82px;
    padding: 4px !important;
  }

  .flow-panel[data-panel='stack'][data-view='focus'] .flow-panel__sensor-channel .sensor-battery-card__gauge {
    width: 32px !important;
    height: 62px !important;
  }

  .flow-panel[data-panel='stack'][data-view='focus'] .flow-panel__sensor-channel .sensor-battery-card__shell {
    width: 25px !important;
    height: 55px !important;
  }

  .flow-panel[data-panel='stack'][data-view='focus'] .flow-panel__sensor-channel .sensor-scale__row {
    display: grid;
    gap: 2px;
  }

  .flow-panel[data-panel='stack'][data-view='focus'] .flow-panel__sensor-channel .sensor-scale__pills {
    justify-content: flex-start;
  }

  .flow-panel[data-panel='stack'][data-view='focus'] .flow-panel__sensor-channel .sensor-scale__heading small {
    font-size: 8px;
  }

  .flow-panel[data-panel='stack'][data-view='focus'] .flow-panel__sensor-channel .sensor-scale__preset--panel {
    min-height: 18px !important;
    font-size: 7.5px !important;
  }

  .flow-panel[data-panel='stack'][data-view='focus'] .flow-panel__sensor-trend {
    grid-template-columns: auto auto minmax(0, 1fr) minmax(72px, .8fr);
  }

  .flow-panel[data-panel='stack'][data-view='focus'] .flow-panel__sensor-trend .sensor-rail__spark {
    grid-column: auto;
    height: 18px;
  }

  .flow-panel[data-panel='stack'][data-view='focus'] .flow-panel__command-list {
    gap: 2px !important;
  }

  .flow-panel[data-panel='stack'][data-view='focus'] .flow-panel__command-grid {
    grid-template-columns: repeat(3, minmax(0, 1fr)) !important;
    gap: 3px !important;
    margin-bottom: 4px !important;
    padding: 4px !important;
  }

  .flow-panel[data-panel='stack'][data-view='focus'] .flow-panel__command-grid span {
    min-height: 24px;
    padding: 3px 5px !important;
  }

  .flow-panel[data-panel='stack'][data-view='focus'] .command-row {
    grid-template-columns: 45px 38px minmax(0, 1fr) 36px !important;
    grid-template-areas:
      "time source action status"
      "route route param param" !important;
    min-height: 34px;
    gap: 2px 4px !important;
    padding: 3px 4px !important;
    font-size: 8.5px !important;
    line-height: 1.1 !important;
  }

  .flow-panel[data-panel='stack'][data-view='focus'] .command-row__route,
  .flow-panel[data-panel='stack'][data-view='focus'] .command-row__param {
    min-width: 0;
    white-space: nowrap !important;
  }
}

@media (max-width: 480px) {
  .flow-panel[data-panel='stack'][data-view='focus'] .flow-panel__device,
  .flow-panel[data-panel='stack'][data-view='focus'] .flow-panel__bridge-facts,
  .flow-panel[data-panel='stack'][data-view='focus'] .flow-panel__bridge-actions {
    grid-template-columns: 1fr 1fr !important;
  }

  .flow-panel[data-panel='stack'][data-view='focus'] .flow-panel__device-actions {
    grid-column: 1 / -1;
  }

  .flow-panel[data-panel='stack'][data-view='focus'] .flow-panel__device-card--hero,
  .flow-panel[data-panel='stack'][data-view='focus'] .flow-panel__device-picker {
    grid-column: auto !important;
  }

  .flow-panel[data-panel='stack'][data-view='focus'] .flow-panel__bridge-actions {
    grid-template-columns: repeat(4, minmax(0, 1fr)) !important;
  }

  .flow-panel[data-panel='stack'][data-view='focus'] .sensor-battery-card--panel {
    grid-template-columns: 42px minmax(0, 1fr) !important;
    min-height: 66px !important;
    padding-inline: 5px !important;
  }

  .flow-panel[data-panel='stack'][data-view='focus'] .sensor-battery-card__gauge {
    width: 40px !important;
    height: 58px !important;
  }

  .flow-panel[data-panel='stack'][data-view='focus'] .sensor-battery-card__shell {
    width: 31px !important;
    height: 50px !important;
  }

  .flow-panel[data-panel='stack'][data-view='focus'] .ceiling-drop__col--nums {
    grid-template-columns: repeat(2, minmax(0, 1fr));
  }
}

</style>
