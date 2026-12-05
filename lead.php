<?php
declare(strict_types=1);

header('Content-Type: application/json; charset=utf-8');
header('X-Content-Type-Options: nosniff');

// === НАСТРОЙКИ TELEGRAM ===
// ВАЖНО: токены и chat_id задаются ТОЛЬКО через переменные окружения сервера.
// Никогда не храните реальные токены в исходном коде.
// После деплоя установите:
//   TELEGRAM_BOT_TOKEN, TELEGRAM_CHAT_ID, MAX_BOT_TOKEN, MAX_CHAT_ID
$BOT_TOKEN = getenv('TELEGRAM_BOT_TOKEN') ?: '';
$CHAT_ID   = getenv('TELEGRAM_CHAT_ID')   ?: '';

// === НАСТРОЙКИ MAX ===
$MAX_TOKEN   = getenv('MAX_BOT_TOKEN') ?: '';
$MAX_CHAT_ID = getenv('MAX_CHAT_ID')   ?: '';

// === НАСТРОЙКИ ПОЧТЫ ===
$MAIL_TO           = 'info@lemsolutions.ru';
$MAIL_FROM         = 'no-reply@lemsolutions.ru';
$ALWAYS_SEND_EMAIL = true; // true — отправлять параллельно на почту и в мессенджеры

// === РАЗРЕШЁННЫЕ ДОМЕНЫ (ORIGIN) ===
$ALLOWED_HOSTS = ['lemsolutions.ru', 'www.lemsolutions.ru', 'localhost', '127.0.0.1'];

// === ОГРАНИЧЕНИЯ НА ВЛОЖЕННЫЙ ФАЙЛ ===
$MAX_FILE_SIZE = 10 * 1024 * 1024; // 10 МБ
$ALLOWED_EXTENSIONS = [
    'pdf', 'jpg', 'jpeg', 'png', 'webp', 'gif', 'bmp', 'tif', 'tiff',
    'doc', 'docx', 'xls', 'xlsx', 'txt', 'rtf', 'csv',
    'zip', 'rar', '7z',
    'cdr', 'ai', 'eps', 'psd',
];

// === 1. ПРОВЕРКА МЕТОДА И ORIGIN ===
if (($_SERVER['REQUEST_METHOD'] ?? '') !== 'POST') {
    http_response_code(405);
    exit(json_encode(['ok' => false, 'error' => 'Method Not Allowed'], JSON_UNESCAPED_UNICODE));
}

$origin = $_SERVER['HTTP_ORIGIN'] ?? '';
if ($origin !== '') {
    $originHost = strtolower((string)parse_url($origin, PHP_URL_HOST));
    if (!in_array($originHost, $ALLOWED_HOSTS, true)) {
        http_response_code(403);
        exit(json_encode(['ok' => false, 'error' => 'Forbidden origin'], JSON_UNESCAPED_UNICODE));
    }
}

// === 2. RATE LIMITING (5 ЗАЯВОК ЗА 10 МИНУТ С ОДНОГО IP) ===
$clientIp = $_SERVER['REMOTE_ADDR'] ?? 'unknown';
$rateFile = sys_get_temp_dir() . '/lem_rl_' . hash('sha256', $clientIp) . '.json';
$now = time();
$window = 600;
$maxRequests = 5;

$fh = @fopen($rateFile, 'c+');
if ($fh !== false) {
    if (flock($fh, LOCK_EX)) {
        $raw = stream_get_contents($fh);
        $timestamps = is_string($raw) ? json_decode($raw, true) : [];
        if (!is_array($timestamps)) {
            $timestamps = [];
        }
        $timestamps = array_values(array_filter(
            $timestamps,
            static fn($t): bool => is_int($t) && ($now - $t) < $window
        ));

        if (count($timestamps) >= $maxRequests) {
            flock($fh, LOCK_UN);
            fclose($fh);
            http_response_code(429);
            exit(json_encode(['ok' => false, 'error' => 'Слишком много запросов. Попробуйте позже.'], JSON_UNESCAPED_UNICODE));
        }

        $timestamps[] = $now;
        ftruncate($fh, 0);
        rewind($fh);
        fwrite($fh, json_encode($timestamps));
        flock($fh, LOCK_UN);
    }
    fclose($fh);
}

// === 3. ЧТЕНИЕ И ВАЛИДАЦИЯ ДАННЫХ ===
$contentType = $_SERVER['CONTENT_TYPE'] ?? '';
if (stripos($contentType, 'application/json') !== false) {
    $data = json_decode(file_get_contents('php://input') ?: '', true);
    if (!is_array($data)) {
        http_response_code(400);
        exit(json_encode(['ok' => false, 'error' => 'Invalid JSON'], JSON_UNESCAPED_UNICODE));
    }
} else {
    $data = $_POST;
}

// Honeypot (защита от ботов)
if (!empty($data['website'])) {
    exit(json_encode(['ok' => true], JSON_UNESCAPED_UNICODE));
}

$strLen = static fn(string $s): int => function_exists('mb_strlen') ? mb_strlen($s, 'UTF-8') : strlen($s);
$strSub = static fn(string $s, int $start, int $len): string =>
    function_exists('mb_substr') ? mb_substr($s, $start, $len, 'UTF-8') : substr($s, $start, $len);

$name    = trim((string)($data['name'] ?? ''));
$phone   = trim((string)($data['phone'] ?? ''));
$email   = trim((string)($data['email'] ?? ''));
$message = $strSub(trim((string)($data['message'] ?? '')), 0, 3000);
$product = $strSub(trim((string)($data['product'] ?? '')), 0, 200);
$source  = ($data['source'] ?? '') === 'catalog' ? 'Каталог' : 'Контакты';
$pageUrl = $strSub(trim((string)($data['pageUrl'] ?? '')), 0, 500);
$consentRaw = $data['consent'] ?? false;
$consent = $consentRaw === true || $consentRaw === 'true' || $consentRaw === 'on' || $consentRaw === '1';

$digits = preg_replace('/\D+/', '', $phone) ?? '';
if ($name === '' || $strLen($name) > 120 || strlen($digits) < 7 || strlen($digits) > 15 || !$consent) {
    http_response_code(400);
    exit(json_encode(['ok' => false, 'error' => 'Заполните обязательные поля корректно.'], JSON_UNESCAPED_UNICODE));
}
if ($email !== '' && !filter_var($email, FILTER_VALIDATE_EMAIL)) {
    http_response_code(400);
    exit(json_encode(['ok' => false, 'error' => 'Некорректный формат Email.'], JSON_UNESCAPED_UNICODE));
}

// === 4. ПРОВЕРКА ВЛОЖЕННОГО ФАЙЛА (ЕСЛИ ЕСТЬ) ===
$attachment = null;
if (isset($_FILES['attachment']) && is_array($_FILES['attachment'])) {
    $fileError = (int)($_FILES['attachment']['error'] ?? UPLOAD_ERR_NO_FILE);

    if ($fileError !== UPLOAD_ERR_NO_FILE) {
        if ($fileError === UPLOAD_ERR_INI_SIZE || $fileError === UPLOAD_ERR_FORM_SIZE) {
            http_response_code(400);
            exit(json_encode(['ok' => false, 'error' => 'Файл превышает допустимый размер (10 МБ).'], JSON_UNESCAPED_UNICODE));
        }
        if ($fileError !== UPLOAD_ERR_OK) {
            http_response_code(400);
            exit(json_encode(['ok' => false, 'error' => 'Ошибка загрузки файла.'], JSON_UNESCAPED_UNICODE));
        }

        $tmpPath  = (string)($_FILES['attachment']['tmp_name'] ?? '');
        $origName = preg_replace('/[\r\n\0\/\\\\]+/', '_', basename((string)($_FILES['attachment']['name'] ?? 'file'))) ?? 'file';
        $fileSize = (int)($_FILES['attachment']['size'] ?? 0);

        if ($fileSize <= 0 || $fileSize > $MAX_FILE_SIZE) {
            http_response_code(400);
            exit(json_encode(['ok' => false, 'error' => 'Размер файла должен быть до 10 МБ.'], JSON_UNESCAPED_UNICODE));
        }

        $ext = strtolower(pathinfo($origName, PATHINFO_EXTENSION));
        if ($ext === '' || !in_array($ext, $ALLOWED_EXTENSIONS, true)) {
            http_response_code(400);
            exit(json_encode(['ok' => false, 'error' => 'Недопустимый формат файла.'], JSON_UNESCAPED_UNICODE));
        }

        if (!is_uploaded_file($tmpPath)) {
            http_response_code(400);
            exit(json_encode(['ok' => false, 'error' => 'Некорректная загрузка файла.'], JSON_UNESCAPED_UNICODE));
        }

        $fileContent = file_get_contents($tmpPath);
        if ($fileContent === false) {
            http_response_code(500);
            exit(json_encode(['ok' => false, 'error' => 'Не удалось прочитать файл.'], JSON_UNESCAPED_UNICODE));
        }

        $mimeType = 'application/octet-stream';
        if (function_exists('finfo_open')) {
            $finfo = finfo_open(FILEINFO_MIME_TYPE);
            if ($finfo !== false) {
                $detected = finfo_file($finfo, $tmpPath);
                if (is_string($detected) && preg_match('#^[a-z0-9.+-]+/[a-z0-9.+-]+$#i', $detected)) {
                    $mimeType = $detected;
                }
                finfo_close($finfo);
            }
        }

        if (preg_match('#^(text/html|image/svg|application/x-httpd-php|application/javascript|text/javascript)#i', $mimeType)) {
            http_response_code(400);
            exit(json_encode(['ok' => false, 'error' => 'Недопустимое содержимое файла.'], JSON_UNESCAPED_UNICODE));
        }

        $attachment = [
            'tmpPath' => $tmpPath,
            'name'    => $origName,
            'mime'    => $mimeType,
            'content' => $fileContent,
        ];
    }
}

// === 5. ПОДГОТОВКА ТЕКСТА ===
if (strlen($digits) === 11 && $digits[0] === '8') {
    $digits = '7' . substr($digits, 1);
}
$formattedPhone = '+' . $digits;
$section = $product !== '' ? "{$source} ({$product})" : $source;

$esc = static fn(string $s): string => htmlspecialchars($s, ENT_QUOTES | ENT_SUBSTITUTE, 'UTF-8');

$tgLines = [
    '<b>Новая заявка — LEM Solutions RU</b>',
    '',
    '<b>Раздел:</b> ' . $esc($section),
    '<b>Имя:</b> ' . $esc($name),
    '<b>Телефон:</b> ' . $esc($formattedPhone),
];
if ($email !== '')   $tgLines[] = '<b>Email:</b> ' . $esc($email);
if ($message !== '') array_push($tgLines, '', '<b>Сообщение:</b>', $esc($message));
if ($attachment !== null) {
    $tgLines[] = '';
    $tgLines[] = '<b>Вложенный файл:</b> ' . $esc($attachment['name']);
}
if ($pageUrl !== '' && preg_match('#^https?://#i', $pageUrl)) {
    array_push($tgLines, '', '<b>Страница:</b> <a href="' . $esc($pageUrl) . '">Открыть источник</a>');
}
$tgText = implode("\n", $tgLines);

// === 6. ОТПРАВКА В TELEGRAM ===
$telegramOk = false;
if ($BOT_TOKEN !== '' && $CHAT_ID !== '') {
    $telegramOk = sendTelegramMessage($BOT_TOKEN, $CHAT_ID, $tgText);
    if ($telegramOk && $attachment !== null) {
        sendTelegramDocument($BOT_TOKEN, $CHAT_ID, $attachment, "Файл к заявке от {$name} ({$formattedPhone})");
    }
}

// === 7. ОТПРАВКА В MAX ===
$maxLines = [
    'Новая заявка — LEM Solutions RU',
    '',
    'Раздел: ' . $section,
    'Имя: ' . $name,
    'Телефон: ' . $formattedPhone,
];
if ($email !== '')   $maxLines[] = 'Email: ' . $email;
if ($message !== '') array_push($maxLines, '', 'Сообщение:', $message);
if ($attachment !== null) {
    $maxLines[] = '';
    $maxLines[] = 'Вложенный файл: ' . $attachment['name'];
}
if ($pageUrl !== '' && preg_match('#^https?://#i', $pageUrl)) {
    array_push($maxLines, '', 'Страница: ' . $pageUrl);
}
$maxText = implode("\n", $maxLines);

$maxOk = false;
if ($MAX_TOKEN !== '' && $MAX_CHAT_ID !== '') {
    $maxAttachmentPayload = null;
    if ($attachment !== null) {
        $maxAttachmentPayload = uploadMaxFile($MAX_TOKEN, $attachment);
    }
    $maxOk = sendMaxMessage($MAX_TOKEN, $MAX_CHAT_ID, $maxText, $maxAttachmentPayload);
}

// === 8. ПАРАЛЛЕЛЬНАЯ ОТПРАВКА НА ПОЧТУ ===
$emailOk = false;
if ($ALWAYS_SEND_EMAIL || (!$telegramOk && !$maxOk)) {
    $textBody = "Новая заявка с сайта LEM Solutions RU\r\n"
        . "========================================\r\n"
        . "Дата: " . date('d.m.Y H:i:s') . "\r\n"
        . "Раздел: {$section}\r\n"
        . "Имя: {$name}\r\n"
        . "Телефон: {$formattedPhone}\r\n"
        . ($email !== '' ? "Email: {$email}\r\n" : '')
        . ($message !== '' ? "\r\nСообщение:\r\n{$message}\r\n" : '')
        . ($attachment !== null ? "\r\nВложенный файл: {$attachment['name']}\r\n" : '')
        . ($pageUrl !== '' ? "\r\nСтраница: {$pageUrl}\r\n" : '');

    $subject = '=?UTF-8?B?' . base64_encode('Новая заявка — ' . $section) . '?=';
    $headers = [
        'MIME-Version: 1.0',
        'From: LEM Solutions RU <' . $MAIL_FROM . '>',
    ];
    if ($email !== '') {
        $headers[] = 'Reply-To: ' . $email;
    }

    if ($attachment === null) {
        $headers[] = 'Content-Type: text/plain; charset=UTF-8';
        $headers[] = 'Content-Transfer-Encoding: 8bit';
        $mailBody  = $textBody;
    } else {
        $boundary  = '==LEM_BOUNDARY_' . bin2hex(random_bytes(12));
        $headers[] = 'Content-Type: multipart/mixed; boundary="' . $boundary . '"';

        $encodedFileName = '=?UTF-8?B?' . base64_encode($attachment['name']) . '?=';
        $encodedContent  = chunk_split(base64_encode($attachment['content']));

        $mailBody  = "--{$boundary}\r\n";
        $mailBody .= "Content-Type: text/plain; charset=UTF-8\r\n";
        $mailBody .= "Content-Transfer-Encoding: 8bit\r\n\r\n";
        $mailBody .= $textBody . "\r\n\r\n";
        $mailBody .= "--{$boundary}\r\n";
        $mailBody .= "Content-Type: {$attachment['mime']}; name=\"{$encodedFileName}\"\r\n";
        $mailBody .= "Content-Transfer-Encoding: base64\r\n";
        $mailBody .= "Content-Disposition: attachment; filename=\"{$encodedFileName}\"\r\n\r\n";
        $mailBody .= $encodedContent . "\r\n";
        $mailBody .= "--{$boundary}--\r\n";
    }

    $emailOk = @mail($MAIL_TO, $subject, $mailBody, implode("\r\n", $headers), '-f' . $MAIL_FROM);
    if (!$emailOk) {
        error_log('MAIL ERROR: mail() returned false for ' . $MAIL_TO);
    }
}

if ($telegramOk || $maxOk || $emailOk) {
    echo json_encode(['ok' => true], JSON_UNESCAPED_UNICODE);
} else {
    http_response_code(502);
    echo json_encode(['ok' => false, 'error' => 'Не удалось доставить заявку.'], JSON_UNESCAPED_UNICODE);
}

// === ФУНКЦИИ TELEGRAM ===

function sendTelegramMessage(string $token, string $chatId, string $text): bool {
    $url = "https://api.telegram.org/bot{$token}/sendMessage";
    $payload = json_encode([
        'chat_id' => $chatId,
        'text' => $text,
        'parse_mode' => 'HTML',
        'link_preview_options' => ['is_disabled' => true],
    ], JSON_UNESCAPED_UNICODE);

    if ($payload === false) return false;

    if (function_exists('curl_init')) {
        $ch = curl_init($url);
        curl_setopt_array($ch, [
            CURLOPT_POST           => true,
            CURLOPT_HTTPHEADER     => ['Content-Type: application/json'],
            CURLOPT_POSTFIELDS     => $payload,
            CURLOPT_RETURNTRANSFER => true,
            CURLOPT_TIMEOUT        => 10,
            CURLOPT_IPRESOLVE      => CURL_IPRESOLVE_V4,
        ]);
        $res  = curl_exec($ch);
        $err  = curl_error($ch);
        $code = (int)curl_getinfo($ch, CURLINFO_HTTP_CODE);
        curl_close($ch);
        $json = is_string($res) ? json_decode($res, true) : null;
        if ($code < 200 || $code >= 300 || empty($json['ok'])) {
            error_log("TG ERROR: curl={$err} | http={$code} | res=" . (string)$res);
            return false;
        }
        return true;
    }

    $ctx = stream_context_create([
        'http' => [
            'method'        => 'POST',
            'header'        => "Content-Type: application/json\r\n",
            'content'       => $payload,
            'timeout'       => 10,
            'ignore_errors' => true,
        ],
    ]);
    $res  = @file_get_contents($url, false, $ctx);
    $json = is_string($res) ? json_decode($res, true) : null;
    if (empty($json['ok'])) {
        error_log("TG ERROR (file_get_contents): res=" . (string)$res);
        return false;
    }
    return true;
}

function sendTelegramDocument(string $token, string $chatId, array $attachment, string $caption): bool {
    if (!function_exists('curl_init') || !class_exists('CURLFile')) {
        return false;
    }
    $url = "https://api.telegram.org/bot{$token}/sendDocument";
    $ch = curl_init($url);
    curl_setopt_array($ch, [
        CURLOPT_POST           => true,
        CURLOPT_POSTFIELDS     => [
            'chat_id'  => $chatId,
            'caption'  => $caption,
            'document' => new CURLFile($attachment['tmpPath'], $attachment['mime'], $attachment['name']),
        ],
        CURLOPT_RETURNTRANSFER => true,
        CURLOPT_TIMEOUT        => 20,
        CURLOPT_IPRESOLVE      => CURL_IPRESOLVE_V4,
    ]);
    $res  = curl_exec($ch);
    $err  = curl_error($ch);
    $code = (int)curl_getinfo($ch, CURLINFO_HTTP_CODE);
    curl_close($ch);
    $json = is_string($res) ? json_decode($res, true) : null;
    if ($code < 200 || $code >= 300 || empty($json['ok'])) {
        error_log("TG DOC ERROR: curl={$err} | http={$code} | res=" . (string)$res);
        return false;
    }
    return true;
}

// === ФУНКЦИИ MAX ===

function uploadMaxFile(string $token, array $attachment): ?array {
    if (!function_exists('curl_init') || !class_exists('CURLFile')) {
        return null;
    }

    $initUrl = 'https://platform-api.max.ru/uploads?type=file';
    $ch = curl_init($initUrl);
    curl_setopt_array($ch, [
        CURLOPT_POST           => true,
        CURLOPT_HTTPHEADER     => ['Authorization: ' . $token],
        CURLOPT_RETURNTRANSFER => true,
        CURLOPT_TIMEOUT        => 10,
        CURLOPT_IPRESOLVE      => CURL_IPRESOLVE_V4,
    ]);
    $res  = curl_exec($ch);
    $err  = curl_error($ch);
    $code = (int)curl_getinfo($ch, CURLINFO_HTTP_CODE);
    curl_close($ch);

    $initJson = is_string($res) ? json_decode($res, true) : null;
    if ($code < 200 || $code >= 300 || empty($initJson['url'])) {
        error_log("MAX UPLOAD INIT ERROR: curl={$err} | http={$code} | res=" . (string)$res);
        return null;
    }

    $uploadUrl = (string)$initJson['url'];
    $ch2 = curl_init($uploadUrl);
    curl_setopt_array($ch2, [
        CURLOPT_POST           => true,
        CURLOPT_HTTPHEADER     => ['Authorization: ' . $token],
        CURLOPT_POSTFIELDS     => [
            'data' => new CURLFile($attachment['tmpPath'], $attachment['mime'], $attachment['name']),
        ],
        CURLOPT_RETURNTRANSFER => true,
        CURLOPT_TIMEOUT        => 20,
        CURLOPT_IPRESOLVE      => CURL_IPRESOLVE_V4,
    ]);
    $res2  = curl_exec($ch2);
    $err2  = curl_error($ch2);
    $code2 = (int)curl_getinfo($ch2, CURLINFO_HTTP_CODE);
    curl_close($ch2);

    $uploadJson = is_string($res2) ? json_decode($res2, true) : null;
    if ($code2 < 200 || $code2 >= 300 || !is_array($uploadJson)) {
        error_log("MAX UPLOAD FILE ERROR: curl={$err2} | http={$code2} | res=" . (string)$res2);
        return null;
    }

    return $uploadJson;
}

function sendMaxMessage(string $token, string $chatId, string $text, ?array $filePayload = null): bool {
    $url = 'https://platform-api.max.ru/messages?chat_id=' . rawurlencode($chatId);
    $body = ['text' => $text];
    if ($filePayload !== null) {
        $body['attachments'] = [
            [
                'type'    => 'file',
                'payload' => $filePayload,
            ],
        ];
    }

    $payload = json_encode($body, JSON_UNESCAPED_UNICODE);
    if ($payload === false) return false;

    if (function_exists('curl_init')) {
        $ch = curl_init($url);
        curl_setopt_array($ch, [
            CURLOPT_POST           => true,
            CURLOPT_HTTPHEADER     => [
                'Authorization: ' . $token,
                'Content-Type: application/json',
            ],
            CURLOPT_POSTFIELDS     => $payload,
            CURLOPT_RETURNTRANSFER => true,
            CURLOPT_TIMEOUT        => 10,
            CURLOPT_IPRESOLVE      => CURL_IPRESOLVE_V4,
        ]);
        $res  = curl_exec($ch);
        $err  = curl_error($ch);
        $code = (int)curl_getinfo($ch, CURLINFO_HTTP_CODE);
        curl_close($ch);

        if ($code < 200 || $code >= 300) {
            error_log("MAX ERROR: curl={$err} | http={$code} | res=" . (string)$res);
            if ($filePayload !== null) {
                return sendMaxMessage($token, $chatId, $text, null);
            }
            return false;
        }
        return true;
    }

    $ctx = stream_context_create([
        'http' => [
            'method'        => 'POST',
            'header'        => "Authorization: {$token}\r\nContent-Type: application/json\r\n",
            'content'       => $payload,
            'timeout'       => 10,
            'ignore_errors' => true,
        ],
    ]);
    $res = @file_get_contents($url, false, $ctx);
    $statusLine = $http_response_header[0] ?? '';
    $httpCode = 0;
    if (preg_match('#HTTP/\S+\s+(\d{3})#', $statusLine, $m)) {
        $httpCode = (int)$m[1];
    }
    if ($res === false || $httpCode < 200 || $httpCode >= 300) {
        error_log("MAX ERROR (file_get_contents): http={$httpCode} | res=" . (string)$res);
        if ($filePayload !== null) {
            return sendMaxMessage($token, $chatId, $text, null);
        }
        return false;
    }
    return true;
}
