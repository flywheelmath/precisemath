import { createRouter, createWebHistory } from 'vue-router';
import { useIdentityStore } from '@/stores/identity';

const router = createRouter({
  history: createWebHistory(import.meta.env.BASE_URL),
  routes: [
    {
      path: '/',
      name: 'home',
      component: () => import('@/views/HomeView.vue'),
      meta: { title: 'PreciseMath' },
    },
    {
      path: '/signin',
      name: 'signin',
      component: () => import('@/views/auth/SignInView.vue'),
      meta: { title: 'Sign In — PreciseMath' },
    },
    {
      path: '/assessments',
      name: 'assessments',
      component: () => import('@/views/AssessmentsView.vue'),
      meta: { title: 'Assessments — PreciseMath' },
    },
    {
      path: '/assessments/public',
      name: 'assessments-public',
      component: () => import('@/views/PublicAssessmentsView.vue'),
      meta: { requiresAuth: false },
    },
    {
      path: '/assessments/:assessmentId',
      name: 'assessment-session',
      component: () => import('@/views/engine/SessionView.vue'),
      meta: { title: 'Assessment — PreciseMath' },
    },
    {
      path: '/teacher/assignments',
      name: 'assignments',
      component: () => import('@/views/teacher/AssignmentsView.vue'),
    },
    {
      path: '/practice',
      name: 'practice',
      component: () => import('@/views/PracticeView.vue'),
      meta: { title: 'Practice — PreciseMath' },
    },
    {
      path: '/session/:category/:skill',
      name: 'session',
      component: () => import('@/views/engine/SessionView.vue'),
      props: true,
      meta: { title: 'Practice Session — PreciseMath' },
    },
    {
      path: '/profile',
      name: 'profile',
      component: () => import('@/views/analytics/ProfileView.vue'),
      meta: { requiresAuth: true, title: 'Profile — PreciseMath' },
    },
    {
      path: '/change-password',
      name: 'change-password',
      component: () => import('@/views/auth/ChangePasswordView.vue'),
      meta: { requiresAuth: true, title: 'Change Password — PreciseMath' },
    },
    {
      path: '/delete-account',
      name: 'delete-account',
      component: () => import('@/views/auth/DeleteAccountView.vue'),
      meta: { requiresAuth: true, title: 'Delete Account — PreciseMath' },
    },


    {
      path: '/teacher/sections',
      name: 'sections',
      component: () => import('@/views/teacher/SectionsView.vue'),
      meta: { requiresAuth: true, title: 'Sections — PreciseMath' },
    },
    {
      path: '/teacher/sections/new',
      name: 'section-create',
      component: () => import('@/views/teacher/SectionFormView.vue'),
      meta: { requiresAuth: true, title: 'New Section — PreciseMath' },
    },
    {
      path: '/teacher/sections/:sectionId/edit',
      name: 'section-edit',
      component: () => import('@/views/teacher/SectionFormView.vue'),
      meta: { requiresAuth: true, title: 'Edit Section — PreciseMath' },
    },
    {
      path: '/teacher/roster',
      name: 'roster-hasher',
      component: () => import('@/views/teacher/RosterHasherView.vue'),
      meta: { requiresAuth: true, title: 'Roster Hasher — PreciseMath' },
    },
    {
      path: '/teacher/items',
      name: 'items',
      component: () => import('@/views/teacher/ItemBankView.vue'),
      meta: { requiresAuth: true, title: 'Item Bank — PreciseMath' },
    },
    {
      path: '/teacher/assessments/:assessmentId/edit',
      name: 'assessment-edit',
      component: () => import('@/views/teacher/AssessmentBuilderView.vue'),
      meta: { requiresAuth: true, title: 'Edit Assessment — PreciseMath' },
    },
    {
      path: '/teacher/assessments/new',
      name: 'assessment-builder',
      component: () => import('@/views/teacher/AssessmentBuilderView.vue'),
      meta: { requiresAuth: true, title: 'Assessment Builder — PreciseMath' },
    },
    {
      path: '/teacher/assessments/:assessmentId/proctor',
      name: 'assessment-proctor',
      component: () => import('@/views/teacher/ProctorView.vue'),
      meta: { requiresAuth: true, title: 'Proctor — PreciseMath' },
    },
    {
      path: '/teacher/assessments/:assessmentId/grade',
      name: 'assessment-speed-grader',
      component: () => import('@/views/teacher/SpeedGraderView.vue'),
      meta: { requiresAuth: true, title: 'Speed Grader — PreciseMath' },
    },
    {
      path: '/teacher/assessments/:assessmentId/attempts',
      name: 'student-grader-entry',
      component: () => import('@/views/teacher/StudentGraderRedirect.vue'),
      meta: { requiresAuth: true, title: 'Student Grader — PreciseMath' },
    },
    {
      path: '/teacher/assessments/:assessmentId/attempts/:attemptId/grade',
      name: 'student-grader',
      component: () => import('@/views/teacher/StudentGraderView.vue'),
      meta: { requiresAuth: true, title: 'Student Grader — PreciseMath' },
    },
    {
      path: '/teacher/assessments/:assessmentId/analytics',
      name: 'assessment-analytics',
      component: () => import('@/views/teacher/AnalyticsView.vue'),
      meta: { requiresAuth: true, title: 'Analytics — PreciseMath' },
    },
  ],
});

router.beforeEach(async (to) => {
  const identityStore = useIdentityStore();

  if (!identityStore.isInitialized) {
    await identityStore.initialize();
  }

  if (to.meta.requiresAuth && !identityStore.isAuthenticated) {
    return { name: 'signin', query: { redirect: to.fullPath } };
  }

  if (to.name === 'signin' && identityStore.isAuthenticated) {
    return { name: 'home' };
  }

  if (to.name === 'assessments' && !identityStore.isAuthenticated) {
    return { name: 'assessments-public' };
  }

  return true;
});

router.afterEach((to) => {
  if (typeof to.meta.title === 'string') {
    document.title = to.meta.title;
  }
});

export default router;
