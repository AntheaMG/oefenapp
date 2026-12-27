// Herkent Spotify- en YouTube-links, ook als er tekst rond staat (zoals bij "Delen").

function eersteUrl(tekst) {
  let t = String(tekst ?? '').trim();
  const gevonden = t.match(/https?:\/\/\S+/i);
  if (gevonden) t = gevonden[0];
  else if (/^[\w.-]+\.[a-z]{2,}\//i.test(t)) t = 'https://' + t;
  else return null;
  try {
    const url = new URL(t);
    url.protocol = 'https:';
    return url;
  } catch {
    return null;
  }
}

export function leesSpotify(tekst) {
  const uri = String(tekst ?? '').trim().match(/^spotify:(track|album|playlist|artist|episode):(\w+)$/);
  if (uri) return `https://open.spotify.com/${uri[1]}/${uri[2]}`;
  const url = eersteUrl(tekst);
  if (!url) return null;
  return ['open.spotify.com', 'spotify.link', 'spotify.app.link'].includes(url.hostname) ? url.href : null;
}

function seconden(t) {
  if (!t) return 0;
  if (/^\d+$/.test(t)) return Number(t);
  const m = t.match(/^(?:(\d+)h)?(?:(\d+)m)?(?:(\d+)s)?$/);
  return m ? Number(m[1] || 0) * 3600 + Number(m[2] || 0) * 60 + Number(m[3] || 0) : 0;
}

export function leesYouTube(tekst) {
  const url = eersteUrl(tekst);
  if (!url) return null;
  const host = url.hostname.replace(/^(www|m|music)\./, '');
  const delen = url.pathname.split('/').filter(Boolean);
  let id = null;
  if (host === 'youtu.be') id = delen[0];
  else if (host === 'youtube.com' || host === 'youtube-nocookie.com') {
    id = ['shorts', 'embed', 'live', 'v'].includes(delen[0]) ? delen[1] : url.searchParams.get('v');
  }
  if (!id || !/^[\w-]{11}$/.test(id)) return null;
  const start = seconden(url.searchParams.get('t') || url.searchParams.get('start'));
  return { id, start, url: `https://www.youtube.com/watch?v=${id}${start ? `&t=${start}s` : ''}` };
}
