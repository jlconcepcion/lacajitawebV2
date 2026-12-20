<?php
/**
 * Dynamic Open Graph & Twitter Card Preview Endpoint (Doteasy / Apache + PHP)
 *
 * Serves per-content Open Graph metadata (with the shared content's exact
 * logo/thumbnail, title, and description) for social media crawlers (WhatsApp,
 * Facebook, X, Telegram, iMessage) and redirects human visitors directly to
 * play that item in LaCajitaTV.
 */

header('Content-Type: text/html; charset=UTF-8');
header('X-Content-Type-Options: nosniff');
header('Referrer-Policy: strict-origin-when-cross-origin');

$rawKind = isset($_GET['kind']) ? (string)$_GET['kind'] : '';
$rawId   = isset($_GET['id'])   ? (string)$_GET['id']   : '';

$kindMap = [
    'series'  => 'series',
    'ch'      => 'ch',
    'content' => 'content',
];

if (!isset($kindMap[$rawKind]) || !preg_match('/^[a-zA-Z0-9_-]{1,64}$/', $rawId)) {
    header('Location: ../?');
    exit;
}

$paramName = $kindMap[$rawKind];
$appId     = '141';
$apiBase   = 'https://tvappbuilder.com/API/V1';

$title       = 'LaCajitaTV';
$description = 'Tu app de televisión en vivo, series y canales favoritos.';
$imageUrl    = '';

/**
 * Fetches JSON with a short 5-minute temp cache so crawler bursts resolve instantly.
 */
function fetchCachedApiJson($url, $cacheKey) {
    $cacheFile = rtrim(sys_get_temp_dir(), DIRECTORY_SEPARATOR) . DIRECTORY_SEPARATOR . 'lacajita_og_' . md5($cacheKey) . '.json';
    if (is_file($cacheFile) && (time() - filemtime($cacheFile)) < 300) {
        $cached = @file_get_contents($cacheFile);
        if ($cached !== false) {
            $decoded = json_decode($cached, true);
            if (is_array($decoded)) return $decoded;
        }
    }

    $ctx = stream_context_create([
        'http' => [
            'method'  => 'GET',
            'timeout' => 4,
            'header'  => "Accept: application/json\r\nUser-Agent: LaCajitaTV-OGPreview/1.0\r\n",
        ],
    ]);

    $raw = @file_get_contents($url, false, $ctx);
    if ($raw === false) return null;

    $decoded = json_decode($raw, true);
    if (is_array($decoded)) {
        @file_put_contents($cacheFile, $raw);
        return $decoded;
    }
    return null;
}

if ($paramName === 'ch') {
    $guide = fetchCachedApiJson($apiBase . '/tv-guide/186?days=2', 'guide_186');
    if (isset($guide['channels']) && is_array($guide['channels'])) {
        foreach ($guide['channels'] as $ch) {
            if ((string)($ch['id'] ?? '') === $rawId || ('feed-' . (string)($ch['id'] ?? '')) === $rawId) {
                $title       = !empty($ch['name']) ? ('En Vivo: ' . $ch['name']) : $title;
                $description = !empty($ch['description']) ? $ch['description'] : ('Mira en vivo "' . ($ch['name'] ?? 'LaCajitaTV') . '" en LaCajitaTV');
                $imageUrl    = $ch['logoUrl'] ?? ($ch['bannerUrl'] ?? '');
                break;
            }
        }
    }
}

if ($imageUrl === '') {
    $feed = fetchCachedApiJson($apiBase . '/embed/feed.php?include_live=true&church=' . $appId, 'feed_' . $appId);
    $lookupId = $rawId;
    if ($paramName === 'ch' && strpos($rawId, 'feed-') === 0) {
        $lookupId = substr($rawId, 5);
    } elseif ($paramName === 'ch' && isset($_GET['content']) && preg_match('/^[a-zA-Z0-9_-]{1,64}$/', (string)$_GET['content'])) {
        $lookupId = (string)$_GET['content'];
    }

    if (is_array($feed)) {
        $candidates = [];
        if (!empty($feed['liveFeed']) && is_array($feed['liveFeed'])) {
            $candidates[] = $feed['liveFeed'];
        }
        if (!empty($feed['categories']) && is_array($feed['categories'])) {
            foreach ($feed['categories'] as $cat) {
                if (!empty($cat['content']) && is_array($cat['content'])) {
                    foreach ($cat['content'] as $item) {
                        $candidates[] = $item;
                    }
                }
            }
        }
        foreach ($candidates as $item) {
            if ((string)($item['id'] ?? '') === $lookupId) {
                $itemTitle   = $item['title'] ?? 'LaCajitaTV';
                $title       = $itemTitle;
                $description = !empty($item['description']) ? $item['description'] : ('Mira "' . $itemTitle . '" en LaCajitaTV');
                $imageUrl    = $item['thumbnail'] ?? '';
                break;
            }
        }
    }
}

$scheme = (!empty($_SERVER['HTTPS']) && $_SERVER['HTTPS'] !== 'off') ? 'https' : 'http';
$host   = $_SERVER['HTTP_HOST'] ?? 'lacajitatv.com';
$scriptDir = rtrim(str_replace('\\', '/', dirname($_SERVER['SCRIPT_NAME'] ?? '/')), '/');
if ($imageUrl === '') {
    $imageUrl = $scheme . '://' . $host . $scriptDir . '/social-preview.png';
}

$escTitle = htmlspecialchars($title . ' | LaCajitaTV', ENT_QUOTES, 'UTF-8');
$escDesc  = htmlspecialchars(preg_replace('/\s+/', ' ', trim($description)), ENT_QUOTES, 'UTF-8');
$escImg   = htmlspecialchars(str_replace('\\', '/', trim($imageUrl)), ENT_QUOTES, 'UTF-8');
$escParam = htmlspecialchars($paramName, ENT_QUOTES, 'UTF-8');
$escId    = htmlspecialchars($rawId, ENT_QUOTES, 'UTF-8');
?>
<!doctype html>
<html lang="es">
  <head>
    <meta charset="UTF-8" />
    <meta name="viewport" content="width=device-width, initial-scale=1.0" />
    <meta http-equiv="Content-Security-Policy" content="default-src 'self'; script-src 'self'; style-src 'self' 'unsafe-inline'; img-src 'self' https: http: data:;" />
    <title><?= $escTitle ?></title>
    <meta name="description" content="<?= $escDesc ?>" />
    <meta property="og:type" content="video.other" />
    <meta property="og:site_name" content="LaCajitaTV" />
    <meta property="og:title" content="<?= $escTitle ?>" />
    <meta property="og:description" content="<?= $escDesc ?>" />
    <meta property="og:image" content="<?= $escImg ?>" />
    <meta property="og:image:secure_url" content="<?= $escImg ?>" />
    <meta property="og:image:alt" content="<?= $escTitle ?>" />
    <meta name="twitter:card" content="summary_large_image" />
    <meta name="twitter:title" content="<?= $escTitle ?>" />
    <meta name="twitter:description" content="<?= $escDesc ?>" />
    <meta name="twitter:image" content="<?= $escImg ?>" />
    <script src="./redirect.js" data-param="<?= $escParam ?>" data-id="<?= $escId ?>"></script>
  </head>
  <body style="background:#120a1c;color:#fff;font-family:sans-serif;display:flex;align-items:center;justify-content:center;min-height:100vh;margin:0;">
    <noscript>
      <a href="../?<?= $escParam ?>=<?= $escId ?>" style="color:#d8b4fe;">Abrir <?= $escTitle ?></a>
    </noscript>
  </body>
</html>
