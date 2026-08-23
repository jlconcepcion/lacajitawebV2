package tv.lacajita.app

import android.app.PictureInPictureParams
import android.os.Build
import android.os.Bundle
import android.util.Rational
import androidx.activity.ComponentActivity
import androidx.activity.compose.setContent
import androidx.activity.enableEdgeToEdge
import androidx.activity.viewModels
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.material3.Surface
import androidx.compose.ui.Modifier
import tv.lacajita.ui.MainScreen
import tv.lacajita.ui.theme.BackgroundDark
import tv.lacajita.ui.theme.LaCajitaTheme
import tv.lacajita.ui.viewmodel.MainViewModel

class MainActivity : ComponentActivity() {

    private val viewModel: MainViewModel by viewModels()

    override fun onCreate(savedInstanceState: Bundle?) {
        enableEdgeToEdge()
        super.onCreate(savedInstanceState)

        setContent {
            LaCajitaTheme {
                Surface(
                    modifier = Modifier.fillMaxSize(),
                    color = BackgroundDark
                ) {
                    MainScreen(viewModel = viewModel)
                }
            }
        }
    }

    override fun onUserLeaveHint() {
        super.onUserLeaveHint()
        // Auto-enter Picture-in-Picture if supported and video is active
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O) {
            val selected = viewModel.uiState.value.selectedItem
            val isPlaying = !selected?.effectiveStreamUrl.isNullOrBlank() ||
                !selected?.effectiveEmbedUrl.isNullOrBlank()
            if (isPlaying) {
                try {
                    val params = PictureInPictureParams.Builder()
                        .setAspectRatio(Rational(16, 9))
                        .build()
                    enterPictureInPictureMode(params)
                } catch (_: Exception) {}
            }
        }
    }
}
