(function (global) {
  'use strict';

  // Konfigurasi publik Supabase (aman untuk frontend / GitHub Pages).
  // Jangan pernah menaruh sb_secret_ atau service_role key di berkas ini.
  global.ARTYON_SUPABASE = Object.freeze({
    url: 'https://aiahhqtukzcmjbrieyys.supabase.co',
    publishableKey: 'sb_publishable_LhNruvxdmSX1R4bd9154pQ_ZjDc3GKE',
    table: 'video_ideas'
  });
})(window);
