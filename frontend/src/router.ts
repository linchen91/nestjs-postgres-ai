import { createRouter, createWebHistory } from 'vue-router';
import Login from './pages/Login.vue';
import Layout from './components/Layout.vue';
import Home from './pages/Home.vue';
import Users from './pages/Users.vue';
import Roles from './pages/Roles.vue';
import Devices from './pages/Devices.vue';
import DevicesMap from './pages/DevicesMap.vue';
import Events from './pages/Events.vue';
import News from './pages/News.vue';
import AISearch from './pages/AISearch.vue';
import DataAnalysis from './pages/DataAnalysis.vue';

const routes = [
  { path: '/', name: 'login', component: Login },
  {
    path: '/',
    component: Layout,
    children: [
      { path: 'home', name: 'home', component: Home },
      { path: 'users', name: 'users', component: Users },
      { path: 'roles', name: 'roles', component: Roles },
      { path: 'devices', name: 'devices', component: Devices },
      { path: 'devicesmap', name: 'devicesmap', component: DevicesMap },
      { path: 'events', name: 'events', component: Events },
      { path: 'news', name: 'news', component: News },
      { path: 'ai/search', name: 'ai-search', component: AISearch },
      { path: 'ai/data', name: 'ai-data', component: DataAnalysis },
    ],
  },
  { path: '/:pathMatch(.*)*', redirect: '/' },
];

const router = createRouter({
  history: createWebHistory(),
  routes,
});

router.beforeEach((to) => {
  const token = localStorage.getItem('token');
  if (!token && to.name !== 'login') {
    return { name: 'login' };
  }
  if (token && to.name === 'login') {
    return { name: 'home' };
  }
  return true;
});

export default router;
