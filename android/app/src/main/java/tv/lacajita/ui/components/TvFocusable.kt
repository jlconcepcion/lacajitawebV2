package tv.lacajita.ui.components

import androidx.compose.animation.core.animateFloatAsState
import androidx.compose.foundation.clickable
import androidx.compose.foundation.focusable
import androidx.compose.foundation.interaction.MutableInteractionSource
import androidx.compose.foundation.interaction.collectIsFocusedAsState
import androidx.compose.foundation.border
import androidx.compose.foundation.shape.CircleShape
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.material3.Icon
import androidx.compose.material3.IconButton
import androidx.compose.runtime.Composable
import androidx.compose.runtime.getValue
import androidx.compose.runtime.remember
import androidx.compose.ui.Modifier
import androidx.compose.ui.composed
import androidx.compose.ui.draw.scale
import androidx.compose.ui.graphics.Shape
import androidx.compose.ui.unit.dp
import tv.lacajita.ui.theme.PrimaryPurple

/**
 * D-pad/remote focus affordance for Android TV: scales up and shows a brand-colored
 * border on the focused element, since [clickable] alone gives no visual feedback for
 * hardware-key navigation (see UI_UX_REVIEW.md finding #6).
 */
fun Modifier.tvFocusableClickable(
    shape: Shape = RoundedCornerShape(8.dp),
    onClick: () -> Unit
): Modifier = composed {
    val interactionSource = remember { MutableInteractionSource() }
    val isFocused by interactionSource.collectIsFocusedAsState()
    val scale by animateFloatAsState(targetValue = if (isFocused) 1.08f else 1f, label = "tvFocusScale")

    this
        .scale(scale)
        .then(
            if (isFocused) Modifier.border(2.dp, PrimaryPurple, shape) else Modifier
        )
        .focusable(interactionSource = interactionSource)
        .clickable(
            interactionSource = interactionSource,
            indication = null,
            onClick = onClick
        )
}

/**
 * Drop-in [IconButton] replacement with the same D-pad focus affordance as
 * [tvFocusableClickable] (scale + border), since a plain [IconButton]'s ripple-on-focus is too
 * subtle to tell which icon is selected on a 10-foot TV screen (UI_UX_REVIEW.md finding #6).
 */
@Composable
fun TvIconButton(
    onClick: () -> Unit,
    modifier: Modifier = Modifier,
    shape: Shape = CircleShape,
    content: @Composable () -> Unit
) {
    val interactionSource = remember { MutableInteractionSource() }
    val isFocused by interactionSource.collectIsFocusedAsState()
    val scale by animateFloatAsState(targetValue = if (isFocused) 1.15f else 1f, label = "tvIconFocusScale")

    IconButton(
        onClick = onClick,
        interactionSource = interactionSource,
        modifier = modifier
            .scale(scale)
            .then(if (isFocused) Modifier.border(2.dp, PrimaryPurple, shape) else Modifier)
    ) {
        content()
    }
}
