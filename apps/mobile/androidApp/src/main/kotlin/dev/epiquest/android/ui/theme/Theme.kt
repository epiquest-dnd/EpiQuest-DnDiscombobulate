package dev.epiquest.android.ui.theme

import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.darkColorScheme
import androidx.compose.runtime.Composable
import androidx.compose.ui.graphics.Color

object Brand {
    val Navy = Color(0xFF14213D)
    val NavyDeep = Color(0xFF0C152A)
    val Gold = Color(0xFFF2A900)
    val GoldLight = Color(0xFFF5BC24)
    val Parchment = Color(0xFFF6EFDF)
    val Sand = Color(0xFFC4B9A2)
    val Stone = Color(0xFF9C937F)
    val EmberLight = Color(0xFFE8A496)
}

private val NightScheme = darkColorScheme(
    primary = Brand.Gold,
    onPrimary = Brand.Navy,
    primaryContainer = Brand.GoldLight,
    onPrimaryContainer = Brand.Navy,
    secondary = Brand.Parchment,
    onSecondary = Brand.Navy,
    background = Brand.Navy,
    onBackground = Brand.Parchment,
    surface = Brand.Navy,
    onSurface = Brand.Parchment,
    surfaceVariant = Brand.NavyDeep,
    onSurfaceVariant = Brand.Sand,
    surfaceContainerHighest = Brand.NavyDeep,
    outline = Brand.Stone,
    outlineVariant = Brand.Stone,
    error = Brand.EmberLight,
    onError = Brand.Navy,
)

@Composable
fun EpiQuestTheme(content: @Composable () -> Unit) {
    MaterialTheme(colorScheme = NightScheme, content = content)
}
