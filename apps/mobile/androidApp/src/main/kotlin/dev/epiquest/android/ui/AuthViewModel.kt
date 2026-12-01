package dev.epiquest.android.ui

import android.util.Log
import androidx.lifecycle.ViewModel
import androidx.lifecycle.viewModelScope
import dev.epiquest.shared.api.ApiException
import dev.epiquest.shared.api.EpiQuestApi
import dev.epiquest.shared.model.LoginInput
import dev.epiquest.shared.model.Message
import dev.epiquest.shared.model.User
import kotlinx.coroutines.CancellationException
import kotlinx.coroutines.flow.MutableStateFlow
import kotlinx.coroutines.flow.StateFlow
import kotlinx.coroutines.flow.asStateFlow
import kotlinx.coroutines.flow.update
import kotlinx.coroutines.launch

private const val TAG = "EpiQuestAuth"

enum class ApiStatus { Checking, Online, Offline }

data class AuthUiState(
    val apiStatus: ApiStatus = ApiStatus.Checking,
    val email: String = "",
    val password: String = "",
    val emailError: Message? = null,
    val passwordError: Message? = null,
    val formError: Message? = null,
    val pending: Boolean = false,
    val user: User? = null,
)

class AuthViewModel(private val api: EpiQuestApi) : ViewModel() {
    private val _state = MutableStateFlow(AuthUiState())
    val state: StateFlow<AuthUiState> = _state.asStateFlow()

    init {
        checkHealth()
    }

    fun checkHealth() {
        _state.update { it.copy(apiStatus = ApiStatus.Checking) }
        viewModelScope.launch {
            val online = runCatchingApi { api.health().status == "ok" } == true
            _state.update { it.copy(apiStatus = if (online) ApiStatus.Online else ApiStatus.Offline) }
        }
    }

    fun onEmailChange(value: String) = _state.update { it.copy(email = value, emailError = null) }

    fun onPasswordChange(value: String) = _state.update { it.copy(password = value, passwordError = null) }

    fun signIn() {
        val current = _state.value
        if (current.pending) return
        val emailError = if (current.email.isBlank()) Message(MessageCodes.EMAIL_REQUIRED) else null
        val passwordError = if (current.password.isEmpty()) Message(MessageCodes.PASSWORD_REQUIRED) else null
        if (emailError != null || passwordError != null) {
            _state.update { it.copy(emailError = emailError, passwordError = passwordError, formError = null) }
            return
        }

        _state.update { it.copy(pending = true, formError = null) }
        viewModelScope.launch {
            try {
                val session = api.login(LoginInput(current.email.trim(), current.password))
                _state.update { it.copy(pending = false, password = "", user = session.user) }
            } catch (error: CancellationException) {
                throw error
            } catch (error: ApiException) {
                _state.update { it.copy(pending = false, formError = error.body) }
            } catch (error: Exception) {
                Log.w(TAG, "Sign-in request failed", error)
                _state.update { it.copy(pending = false, formError = Message(MessageCodes.SERVER_UNREACHABLE)) }
            }
        }
    }

    fun signOut() {
        viewModelScope.launch {
            runCatchingApi { api.logout() }
            _state.update { AuthUiState(apiStatus = it.apiStatus, email = it.email) }
        }
    }

    private suspend fun <T> runCatchingApi(block: suspend () -> T): T? =
        try {
            block()
        } catch (error: CancellationException) {
            throw error
        } catch (error: Exception) {
            Log.w(TAG, "API request failed", error)
            null
        }
}
