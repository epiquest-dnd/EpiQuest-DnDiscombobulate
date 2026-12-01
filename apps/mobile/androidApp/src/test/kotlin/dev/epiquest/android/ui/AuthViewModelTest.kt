package dev.epiquest.android.ui

import dev.epiquest.shared.api.EpiQuestApi
import io.ktor.client.engine.mock.MockEngine
import io.ktor.client.engine.mock.respond
import io.ktor.http.HttpHeaders
import io.ktor.http.HttpStatusCode
import io.ktor.http.headersOf
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.ExperimentalCoroutinesApi
import kotlinx.coroutines.flow.first
import kotlinx.coroutines.test.UnconfinedTestDispatcher
import kotlinx.coroutines.test.resetMain
import kotlinx.coroutines.test.runTest
import kotlinx.coroutines.test.setMain
import org.junit.After
import org.junit.Assert.assertEquals
import org.junit.Assert.assertFalse
import org.junit.Assert.assertNull
import org.junit.Before
import org.junit.Test

private const val USER_JSON = """
{"id":"0190c1b2-7a7e-7cc1-9a3b-2f4d5e6f7a8b","role":"user","email":"mira@example.com",
"displayName":"Mira","locale":"en","preferences":{},
"createdAt":"2026-12-01T10:00:00.000Z","updatedAt":"2026-12-01T10:00:00.000Z"}
"""

private val jsonHeaders = headersOf(HttpHeaders.ContentType, "application/json")

@OptIn(ExperimentalCoroutinesApi::class)
class AuthViewModelTest {
    @Before
    fun setUp() {
        Dispatchers.setMain(UnconfinedTestDispatcher())
    }

    @After
    fun tearDown() {
        Dispatchers.resetMain()
    }

    private fun viewModel(loginStatus: HttpStatusCode = HttpStatusCode.OK, online: Boolean = true): AuthViewModel {
        val engine = MockEngine { request ->
            when (request.url.encodedPath) {
                "/api/health" ->
                    if (online) respond("""{"status":"ok"}""", HttpStatusCode.OK, jsonHeaders)
                    else throw java.io.IOException("Connection refused")
                "/api/auth/mobile/login" ->
                    if (loginStatus == HttpStatusCode.OK) {
                        respond(
                            """{"user":$USER_JSON,"token":"secret-token","expiresAt":"2026-12-08T10:00:00.000Z"}""",
                            HttpStatusCode.OK,
                            jsonHeaders,
                        )
                    } else {
                        respond("""{"code":"auth.invalidCredentials"}""", loginStatus, jsonHeaders)
                    }
                else -> respond("", HttpStatusCode.NoContent)
            }
        }
        return AuthViewModel(EpiQuestApi("http://10.0.2.2:3000/", engine = engine))
    }

    private suspend fun AuthViewModel.settled(): AuthUiState =
        state.first { it.apiStatus != ApiStatus.Checking }

    @Test
    fun reportsWhetherTheServerAnswers() = runTest {
        assertEquals(ApiStatus.Online, viewModel().settled().apiStatus)
        assertEquals(ApiStatus.Offline, viewModel(online = false).settled().apiStatus)
    }

    @Test
    fun flagsEmptyFieldsWithoutCallingTheApi() = runTest {
        val viewModel = viewModel()

        viewModel.signIn()

        val state = viewModel.state.value
        assertEquals(MessageCodes.EMAIL_REQUIRED, state.emailError?.code)
        assertEquals(MessageCodes.PASSWORD_REQUIRED, state.passwordError?.code)
        assertFalse(state.pending)
    }

    @Test
    fun signsInAndForgetsThePassword() = runTest {
        val viewModel = viewModel()
        viewModel.onEmailChange("mira@example.com")
        viewModel.onPasswordChange("dragonfire-42")

        viewModel.signIn()

        val state = viewModel.state.first { !it.pending }
        assertEquals("Mira", state.user?.displayName)
        assertEquals("", state.password)
        assertNull(state.formError)
    }

    @Test
    fun showsTheCodeReturnedByTheServer() = runTest {
        val viewModel = viewModel(loginStatus = HttpStatusCode.Unauthorized)
        viewModel.onEmailChange("mira@example.com")
        viewModel.onPasswordChange("wrong password")

        viewModel.signIn()

        val state = viewModel.state.first { !it.pending }
        assertEquals("auth.invalidCredentials", state.formError?.code)
        assertNull(state.user)
        assertEquals("mira@example.com", state.email)
    }

    @Test
    fun signsOutAndKeepsTheEmail() = runTest {
        val viewModel = viewModel()
        viewModel.onEmailChange("mira@example.com")
        viewModel.onPasswordChange("dragonfire-42")
        viewModel.signIn()
        viewModel.state.first { it.user != null }

        viewModel.signOut()

        val state = viewModel.state.first { it.user == null }
        assertNull(state.user)
        assertEquals("mira@example.com", state.email)
    }
}
