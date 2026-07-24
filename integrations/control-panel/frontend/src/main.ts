import { createApp } from 'vue'
import './style.css'
import './bootstrapPathRedirect'
import App from './App.vue'
import { router } from './router'
import { initAnalytics } from './analytics'
import { ElLoadingDirective } from 'element-plus'
import 'element-plus/es/components/loading/style/css'
import 'element-plus/es/components/message/style/css'
import 'element-plus/es/components/message-box/style/css'

const app = createApp(App)

app
  .directive('loading', ElLoadingDirective)
  .use(router)
  .mount('#app')

initAnalytics(router)
