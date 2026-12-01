package dev.epiquest.android.ui

import androidx.compose.runtime.Composable
import androidx.compose.ui.res.stringResource
import dev.epiquest.android.R
import dev.epiquest.shared.model.Message

object MessageCodes {
    const val EMAIL_REQUIRED = "auth.validation.emailRequired"
    const val PASSWORD_REQUIRED = "auth.validation.passwordRequired"
    const val SERVER_UNREACHABLE = "server.unreachable"
}

@Composable
fun messageText(message: Message): String {
    val param = { name: String -> message.params[name]?.content ?: "" }
    return when (message.code) {
        MessageCodes.EMAIL_REQUIRED -> stringResource(R.string.error_email_required)
        MessageCodes.PASSWORD_REQUIRED -> stringResource(R.string.error_password_required)
        MessageCodes.SERVER_UNREACHABLE -> stringResource(R.string.error_server_unreachable)
        "auth.invalidCredentials" -> stringResource(R.string.error_auth_invalid_credentials)
        "auth.invalidInput" -> stringResource(R.string.error_auth_invalid_input)
        "auth.weakPassword" ->
            stringResource(R.string.error_auth_weak_password, param("min"), param("max"))
        "auth.emailTaken" -> stringResource(R.string.error_auth_email_taken)
        "auth.unauthenticated" -> stringResource(R.string.error_auth_unauthenticated)
        else -> stringResource(R.string.error_server_internal)
    }
}
