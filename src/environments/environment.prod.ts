export const environment = {
  production: true,
  // Option A (Recommended): Same-domain Nginx reverse proxy
  apiUrl: '/api',
  hubUrl: '/hubs/user-status',
  // Option B: Separate API subdomain (uncomment and replace domain)
  // apiUrl: 'https://api.yourdomain.com/api',
  // hubUrl: 'https://api.yourdomain.com/hubs/user-status',
  apiQueryUserIdFallback: undefined as string | undefined,
};
