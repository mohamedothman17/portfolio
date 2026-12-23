/* Botanica desk: apply the person's theme before first paint (light by default; dark; or system). Load in <head> without defer. */
(function(){ try {
  var r = JSON.parse(localStorage.getItem('botanica.roles.v1') || '{}'), u = r.current || 'u-owner';
  var t = localStorage.getItem('botanica.theme.' + u) || 'light';
  if (t === 'system') t = matchMedia('(prefers-color-scheme: dark)').matches ? 'dark' : 'light';
  document.documentElement.setAttribute('data-theme', t === 'dark' ? 'dark' : 'light');
} catch (e) { document.documentElement.setAttribute('data-theme', 'light'); } })();
