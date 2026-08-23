package tv.lacajita.ui.player

import android.annotation.SuppressLint
import android.graphics.Color
import android.view.ViewGroup
import android.webkit.WebChromeClient
import android.webkit.WebResourceRequest
import android.webkit.WebSettings
import android.webkit.WebView
import android.webkit.WebViewClient
import android.widget.FrameLayout
import androidx.compose.foundation.background
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.runtime.DisposableEffect
import androidx.compose.runtime.remember
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.graphics.Color as ComposeColor
import androidx.compose.ui.platform.LocalContext
import androidx.compose.ui.platform.LocalLifecycleOwner
import androidx.compose.ui.viewinterop.AndroidView
import androidx.lifecycle.Lifecycle
import androidx.lifecycle.LifecycleEventObserver

/** Only http/https may be loaded or navigated to; blocks intent://, javascript:, file:, etc. */
private fun isSafeWebUrl(url: String?): Boolean {
    if (url == null) return false
    val scheme = url.trim().substringBefore("://", missingDelimiterValue = "").lowercase()
    return scheme == "http" || scheme == "https"
}

@SuppressLint("SetJavaScriptEnabled")
@Composable
fun WebEmbedPlayer(
    embedContent: String,
    modifier: Modifier = Modifier
) {
    val context = LocalContext.current

    val isFullHtmlCheck = embedContent.trim().startsWith("<iframe") ||
        embedContent.trim().startsWith("<div") ||
        embedContent.trim().startsWith("<video")

    if (!isFullHtmlCheck && !isSafeWebUrl(embedContent.trim())) {
        Box(
            modifier = modifier
                .fillMaxSize()
                .background(ComposeColor.Black),
            contentAlignment = Alignment.Center
        ) {
            Text(text = "Contenido no disponible", color = ComposeColor.White)
        }
        return
    }

    val webView = remember(embedContent) {
        WebView(context).apply {
            layoutParams = FrameLayout.LayoutParams(
                ViewGroup.LayoutParams.MATCH_PARENT,
                ViewGroup.LayoutParams.MATCH_PARENT
            )
            setBackgroundColor(Color.BLACK)

            settings.apply {
                javaScriptEnabled = true
                domStorageEnabled = true
                mediaPlaybackRequiresUserGesture = false
                loadWithOverviewMode = true
                useWideViewPort = true
                mixedContentMode = WebSettings.MIXED_CONTENT_COMPATIBILITY_MODE
                allowFileAccess = false
                allowContentAccess = false
            }

            webChromeClient = WebChromeClient()
            webViewClient = object : WebViewClient() {
                override fun shouldOverrideUrlLoading(
                    view: WebView,
                    request: WebResourceRequest
                ): Boolean {
                    // Block navigation to non-http(s) schemes (intent://, javascript:, file:, etc.)
                    return !isSafeWebUrl(request.url.toString())
                }
            }

            if (isFullHtmlCheck) {
                // embedContent is trusted first-party content from the API (network_security_config.xml
                // forces HTTPS + no cert pinning yet for tvappbuilder.com) rendered with that origin.
                // It is not sanitized against XSS; navigation away from it is still restricted to
                // http/https above. Accepted risk scoped to the first-party backend, see SECURITY_QA_REVIEW.md.
                val styledHtml = """
                    <!DOCTYPE html>
                    <html>
                    <head>
                        <meta name="viewport" content="width=device-width, initial-scale=1.0, maximum-scale=1.0, user-scalable=no">
                        <style>
                            * { margin: 0; padding: 0; box-sizing: border-box; }
                            html, body { width: 100%; height: 100%; background: #000; overflow: hidden; display: flex; align-items: center; justify-content: center; }
                            iframe, video { width: 100% !important; height: 100% !important; border: 0; }
                        </style>
                    </head>
                    <body>
                        $embedContent
                    </body>
                    </html>
                """.trimIndent()
                loadDataWithBaseURL("https://tvappbuilder.com", styledHtml, "text/html", "UTF-8", null)
            } else {
                val urlWithAutoplay = if (!embedContent.contains("autoplay")) {
                    embedContent + (if (embedContent.contains("?")) "&" else "?") + "autoplay=1"
                } else {
                    embedContent
                }
                loadUrl(urlWithAutoplay)
            }
        }
    }

    DisposableEffect(webView) {
        onDispose {
            webView.stopLoading()
            webView.loadUrl("about:blank")
            webView.destroy()
        }
    }

    // Pause JS/media timers when the app truly leaves the foreground.
    val lifecycleOwner = LocalLifecycleOwner.current
    DisposableEffect(webView, lifecycleOwner) {
        val observer = LifecycleEventObserver { _, event ->
            when (event) {
                Lifecycle.Event.ON_STOP -> {
                    webView.onPause()
                    webView.pauseTimers()
                }
                Lifecycle.Event.ON_START -> {
                    webView.onResume()
                    webView.resumeTimers()
                }
                else -> Unit
            }
        }
        lifecycleOwner.lifecycle.addObserver(observer)
        onDispose {
            lifecycleOwner.lifecycle.removeObserver(observer)
        }
    }

    AndroidView(
        factory = { webView },
        modifier = modifier
    )
}
