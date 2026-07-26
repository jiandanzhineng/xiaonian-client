<template>
  <div id="app">
    <div class="app-container" :class="{ 'app-container--setup': setupImmersive }">
      <!-- 左侧导航栏 -->
      <div 
        v-if="!setupImmersive"
        class="sidebar"
        :class="{ 'sidebar-collapsed': !sidebarExpanded, 'sidebar-hover-expanded': sidebarHovering && isCollapsed && !isMobile }"
        :style="{ width: sidebarWidth }"
        @mouseenter="sidebarHovering = true"
        @mouseleave="sidebarHovering = false"
      >
        <div class="sidebar-header">
          <div v-if="sidebarExpanded" class="logo">
            <span>控制面板</span>
          </div>
          <el-button 
            :icon="isCollapsed ? Expand : Fold" 
            @click="toggleSidebar"
            class="toggle-btn"
            text
          />
        </div>
        
          <el-menu
            :default-active="menuActive"
            class="sidebar-menu"
            :collapse="!sidebarExpanded"
            :collapse-transition="false"
            router
          >
          <el-menu-item index="/home">
            <el-icon><HomeFilled /></el-icon>
            <template #title>首页</template>
          </el-menu-item>

          <el-menu-item index="/setup">
            <el-icon><Operation /></el-icon>
            <template #title>设备接入</template>
          </el-menu-item>

          <el-menu-item index="/devices">
	            <el-icon><Monitor /></el-icon>
	            <template #title>设备管理</template>
	          </el-menu-item>

	          <el-menu-item index="/plays">
	            <el-icon><VideoPlay /></el-icon>
	            <template #title>本地游戏</template>
          </el-menu-item>

          <el-menu-item index="/browser">
            <el-icon><Compass /></el-icon>
            <template #title>在线游戏</template>
          </el-menu-item>

          <el-menu-item index="/network">
            <el-icon><Connection /></el-icon>
            <template #title>网络设置</template>
          </el-menu-item>
          
          <el-menu-item index="/logs">
            <el-icon><Document /></el-icon>
            <template #title>日志管理</template>
          </el-menu-item>
        </el-menu>
      </div>

      <!-- 主内容区域 -->
      <div
        class="main-container"
        :class="{ 'main-container--immersive': setupImmersive }"
        :style="{ '--sidebar-width': contentSidebarWidth }"
      >
        <!-- 顶部工具栏 -->
        <div v-if="!setupImmersive" class="main-header">
          <div class="header-content">
            <!-- 移动端菜单按钮 -->
            <el-button 
              v-if="isMobile"
              :icon="Menu" 
              @click="toggleSidebar"
              class="mobile-menu-btn"
              text
            />
            <el-breadcrumb separator="/">
              <el-breadcrumb-item :to="{ path: '/home' }">首页</el-breadcrumb-item>
              <el-breadcrumb-item v-if="$route.meta.title && $route.path !== '/home'">{{ $route.meta.title }}</el-breadcrumb-item>
            </el-breadcrumb>
          </div>
        </div>

        <!-- 主要内容 -->
        <div class="main-content" :class="{ 'main-content--immersive': setupImmersive }">
          <router-view />
        </div>
      </div>
    </div>

    <RealtimeControlHud v-if="shouldShowRealtimeHud" />
    <GlobalXiaoNianPet v-if="petVisible" />

    <!-- 移动端遮罩层 -->
    <div 
      v-if="!setupImmersive && isMobile && !isCollapsed"
      class="mobile-overlay"
      @click="toggleSidebar"
    ></div>
  </div>
</template>

<script setup lang="ts">
import { ref, computed, onMounted, onUnmounted, defineAsyncComponent, watch } from 'vue'
import { useRoute } from 'vue-router'
import { Monitor, VideoPlay, Connection, Expand, Fold, HomeFilled, Menu, Document, Compass, Operation } from '@element-plus/icons-vue'

const RealtimeControlHud = defineAsyncComponent(() => import('./components/RealtimeControlHud.vue'))
const GlobalXiaoNianPet = defineAsyncComponent(() => import('./components/GlobalXiaoNianPet.vue'))

const route = useRoute()
const isCollapsed = ref(true)
const isMobile = ref(false)
const showXiaoNianPet = ref(false)
const setupWelcomeCoverOpen = ref(route.path === '/setup')
const sidebarHovering = ref(false)
let xiaoNianIdleHandle: number | null = null
let setupWelcomeObserver: MutationObserver | null = null

// 本地游戏相关页面（/plays、配置、运行）统一高亮「本地游戏」入口
const menuActive = computed(() => (route.path.startsWith('/plays') ? '/plays' : route.path))
const setupImmersive = computed(() => route.path === '/setup' && setupWelcomeCoverOpen.value)
const sidebarExpanded = computed(() => isMobile.value ? !isCollapsed.value : (!isCollapsed.value || sidebarHovering.value))
const sidebarWidth = computed(() => sidebarExpanded.value ? '200px' : '64px')
const contentSidebarWidth = computed(() => {
  if (setupImmersive.value || isMobile.value) return '0px'
  return isCollapsed.value ? '64px' : '200px'
})
// HUD 是给酒馆/插件运行态承接真机状态的，不作为设备接入页或控制台页的主面板。
const shouldShowRealtimeHud = computed(() => String(route.name || '') === 'plugin_run')
const petVisible = computed(() => showXiaoNianPet.value && !setupWelcomeCoverOpen.value)

const checkMobile = () => {
  isMobile.value = window.innerWidth <= 768
  if (isMobile.value) {
    isCollapsed.value = true
    sidebarHovering.value = false
  }
}

const toggleSidebar = () => {
  isCollapsed.value = !isCollapsed.value
}

const refreshSetupWelcomeCover = () => {
  setupWelcomeCoverOpen.value = route.path === '/setup' && !!document.querySelector('.setup-page--welcome')
}

const handleSetupWelcomeCover = (event: Event) => {
  const detail = (event as CustomEvent<{ open?: boolean }>).detail || {}
  setupWelcomeCoverOpen.value = route.path === '/setup' && detail.open === true
}

onMounted(() => {
  checkMobile()
  window.addEventListener('resize', checkMobile)
  window.addEventListener('cp:setup-welcome-cover', handleSetupWelcomeCover as EventListener)
  setupWelcomeObserver = new MutationObserver(refreshSetupWelcomeCover)
  setupWelcomeObserver.observe(document.body, { childList: true, subtree: true, attributes: true, attributeFilter: ['class'] })
  window.setTimeout(refreshSetupWelcomeCover, 0)
  const revealPet = () => { showXiaoNianPet.value = true }
  const requestIdle = (window as any).requestIdleCallback
  if (typeof requestIdle === 'function') {
    xiaoNianIdleHandle = requestIdle(revealPet, { timeout: 1200 })
  } else {
    xiaoNianIdleHandle = window.setTimeout(revealPet, 360)
  }
})

watch(() => route.path, () => {
  window.setTimeout(refreshSetupWelcomeCover, 0)
})

onUnmounted(() => {
  window.removeEventListener('resize', checkMobile)
  window.removeEventListener('cp:setup-welcome-cover', handleSetupWelcomeCover as EventListener)
  setupWelcomeObserver?.disconnect()
  setupWelcomeObserver = null
  const cancelIdle = (window as any).cancelIdleCallback
  if (!showXiaoNianPet.value && xiaoNianIdleHandle !== null) {
    if (typeof cancelIdle === 'function') cancelIdle(xiaoNianIdleHandle)
    else window.clearTimeout(xiaoNianIdleHandle)
  }
})
</script>

<style>
/* 全局样式重置 */
* {
  margin: 0;
  padding: 0;
  box-sizing: border-box;
}

html, body {
  height: 100%;
  margin: 0;
  padding: 0;
  overflow: hidden;
}

#app {
  height: 100vh;
  margin: 0;
  padding: 0;
}
</style>

<style scoped>
.app-container {
  height: 100vh;
  position: relative;
  margin: 0;
  padding: 0;
  overflow: hidden;
}

.sidebar {
  background-color: #304156;
  transition: width 0.24s ease, box-shadow 0.24s ease;
  height: 100vh;
  overflow-y: auto;
  position: fixed;
  top: 0;
  left: 0;
  z-index: 1000;
}

.sidebar-collapsed {
  width: 64px !important;
}

.sidebar-hover-expanded {
  box-shadow: 10px 0 28px rgba(18, 30, 45, 0.18);
}

.sidebar-header {
  height: 60px;
  display: flex;
  align-items: center;
  justify-content: space-between;
  padding: 0 16px;
  border-bottom: 1px solid #434a50;
}

.logo {
  color: #fff;
  font-size: 18px;
  font-weight: bold;
  white-space: nowrap;
  overflow: hidden;
}

.toggle-btn {
  color: #fff !important;
  padding: 8px !important;
  min-height: auto !important;
}

.toggle-btn:hover {
  background-color: rgba(255, 255, 255, 0.1) !important;
}

.sidebar-menu {
  border: none;
  background-color: transparent;
}

.sidebar-menu .el-menu-item {
  color: #bfcbd9;
  border-bottom: 1px solid #434a50;
}

.sidebar-menu .el-menu-item:hover {
  background-color: #434a50;
  color: #fff;
}

.sidebar-menu .el-menu-item.is-active {
  background-color: #409eff;
  color: #fff;
}

.main-container {
  height: 100vh;
  background-color: #f0f2f5;
  transition: left 0.3s ease;
  display: flex;
  flex-direction: column;
  position: fixed;
  top: 0;
  right: 0;
  bottom: 0;
  left: var(--sidebar-width, 200px);
  min-width: 0;
  overflow: hidden;
}

.main-header {
  background-color: #fff;
  border-bottom: 1px solid #e6e6e6;
  padding: 0 16px;
  height: 60px;
  display: flex;
  align-items: center;
  box-shadow: 0 1px 4px rgba(0, 21, 41, 0.08);
  flex-shrink: 0;
  margin: 0;
}

.header-content {
  width: 100%;
  display: flex;
  align-items: center;
  gap: 12px;
}

.mobile-menu-btn {
  color: #606266 !important;
  padding: 8px !important;
  min-height: auto !important;
}

.mobile-menu-btn:hover {
  background-color: rgba(0, 0, 0, 0.05) !important;
}

.main-content {
  padding: 16px;
  background-color: #f0f2f5;
  flex: 1;
  overflow-y: auto;
  overflow-x: hidden;
  margin: 0;
  padding-bottom: 104px;
  min-width: 0;
}

.app-container--setup {
  background: #f5f1e8;
}

.main-container--immersive {
  left: 0 !important;
  background: transparent;
}

.main-content--immersive {
  padding: 0;
  padding-bottom: 0;
  background: transparent;
}

.mobile-overlay {
  position: fixed;
  top: 0;
  left: 0;
  right: 0;
  bottom: 0;
  background-color: rgba(0, 0, 0, 0.5);
  z-index: 999;
}

/* 移动端适配 */
@media (max-width: 768px) {
  .sidebar {
    transition: transform 0.3s ease, width 0.3s ease;
    box-shadow: 2px 0 8px rgba(0, 0, 0, 0.15);
    width: 240px !important;
  }
  
  .sidebar.sidebar-collapsed {
    transform: translateX(-100%);
  }
  
  .sidebar:not(.sidebar-collapsed) {
    transform: translateX(0);
  }
  
  .main-container {
    left: 0 !important;
  }
  
  .main-header {
    padding: 0 12px;
    height: 56px;
  }
  
  .main-content {
    padding: 0;
    margin: 0;
    padding-bottom: 88px;
  }
  
  .sidebar-header {
    height: 56px;
    padding: 0 12px;
  }
  
  .logo {
    font-size: 16px;
  }
  
  .toggle-btn {
    padding: 12px !important;
  }
  
  .sidebar-menu .el-menu-item {
    height: 48px;
    line-height: 48px;
    font-size: 14px;
  }
}

@media (max-width: 480px) {
  .main-content {
    padding: 0;
    margin: 0;
    padding-bottom: 88px;
  }
  
  .main-header {
    padding: 0 8px;
    height: 52px;
  }
  
  .sidebar:not(.sidebar-collapsed) {
    width: 220px !important;
  }
  
  .sidebar-header {
    padding: 0 8px;
    height: 52px;
  }
  
  .sidebar-menu .el-menu-item {
    height: 44px;
    line-height: 44px;
    font-size: 13px;
    padding-left: 16px !important;
  }
  
  .logo {
    font-size: 15px;
  }
}
</style>
