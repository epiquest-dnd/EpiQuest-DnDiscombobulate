package dev.epiquest.android

import android.content.Context
import android.content.pm.PackageManager
import android.os.Build
import java.net.URI

object LocalNetwork {
    const val PERMISSION = "android.permission.ACCESS_LOCAL_NETWORK"

    private val localHosts = Regex("""^(localhost|127\..*|10\..*|192\.168\..*|172\.(1[6-9]|2\d|3[01])\..*)$""")

    fun isLocal(baseUrl: String): Boolean =
        runCatching { URI(baseUrl).host }.getOrNull()?.let(localHosts::matches) == true

    fun needsPermission(context: Context, baseUrl: String): Boolean =
        Build.VERSION.SDK_INT >= 37 &&
            isLocal(baseUrl) &&
            context.checkSelfPermission(PERMISSION) != PackageManager.PERMISSION_GRANTED
}
