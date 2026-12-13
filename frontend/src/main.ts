import { createApp } from 'vue';
import App from './App.vue';
import router from './router';
import 'bootstrap/dist/css/bootstrap.min.css';
import 'leaflet/dist/leaflet.css';
import './styles.css';
import { loadConfig } from './config';

void loadConfig().finally(() => {
  createApp(App).use(router).mount('#app');
});
