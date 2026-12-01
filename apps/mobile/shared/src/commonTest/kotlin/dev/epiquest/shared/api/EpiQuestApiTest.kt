package dev.epiquest.shared.api

import dev.epiquest.shared.model.LoginInput
import io.ktor.client.engine.mock.MockEngine
import io.ktor.client.engine.mock.MockRequestHandleScope
import io.ktor.client.engine.mock.respond
import io.ktor.client.request.HttpRequestData
import io.ktor.client.request.HttpResponseData
import io.ktor.http.HttpHeaders
import io.ktor.http.HttpStatusCode
import io.ktor.http.content.TextContent
import io.ktor.http.headersOf
import kotlinx.coroutines.test.runTest
import kotlin.test.Test
import kotlin.test.assertEquals
import kotlin.test.assertFailsWith
import kotlin.test.assertFalse
import kotlin.test.assertTrue

private const val USER_JSON = """
{"id":"0190c1b2-7a7e-7cc1-9a3b-2f4d5e6f7a8b","role":"user","email":"mira@example.com",
"displayName":"Mira","locale":"en","preferences":{},
"createdAt":"2026-12-01T10:00:00.000Z","updatedAt":"2026-12-01T10:00:00.000Z"}
"""

private val jsonHeaders = headersOf(HttpHeaders.ContentType, "application/json")

private fun MockRequestHandleScope.json(body: String, status: HttpStatusCode = HttpStatusCode.OK): HttpResponseData =
    respond(body, status, jsonHeaders)

class EpiQuestApiTest {
    private val requests = mutableListOf<HttpRequestData>()

    private fun api(handler: MockRequestHandleScope.(HttpRequestData) -> HttpResponseData): EpiQuestApi {
        val engine = MockEngine { request ->
            requests += request
            handler(request)
        }
        return EpiQuestApi(baseUrl = "http://10.0.2.2:3000/", engine = engine)
    }

    @Test
    fun readsTheHealthOfTheApi() = runTest {
        val api = api { json("""{"status":"ok"}""") }

        assertEquals("ok", api.health().status)
        assertEquals("http://10.0.2.2:3000/api/health", requests.single().url.toString())
    }

    @Test
    fun signsInThenSendsTheTokenAsABearer() = runTest {
        val api = api { request ->
            when (request.url.encodedPath) {
                "/api/auth/mobile/login" ->
                    json("""{"user":$USER_JSON,"token":"secret-token","expiresAt":"2026-12-08T10:00:00.000Z"}""")
                else -> json(USER_JSON)
            }
        }

        val session = api.login(LoginInput("mira@example.com", "dragonfire-42"))
        assertEquals("Mira", session.user.displayName)
        assertTrue(api.isSignedIn)

        val login = requests[0]
        assertEquals("application/json", (login.body as TextContent).contentType.toString())
        assertTrue((login.body as TextContent).text.contains("\"email\":\"mira@example.com\""))

        api.me()
        assertEquals("Bearer secret-token", requests[1].headers[HttpHeaders.Authorization])
    }

    @Test
    fun turnsServerErrorsIntoApiExceptionsWithTheirCode() = runTest {
        val api = api { json("""{"code":"auth.invalidCredentials"}""", HttpStatusCode.Unauthorized) }

        val error = assertFailsWith<ApiException> { api.login(LoginInput("mira@example.com", "nope")) }
        assertEquals(401, error.status)
        assertEquals("auth.invalidCredentials", error.body.code)
        assertFalse(api.isSignedIn)
    }

    @Test
    fun keepsTheParametersOfAMessage() = runTest {
        val api = api {
            json("""{"code":"auth.weakPassword","params":{"min":8,"max":128}}""", HttpStatusCode.BadRequest)
        }

        val error = assertFailsWith<ApiException> { api.login(LoginInput("mira@example.com", "d20")) }
        assertEquals("8", error.body.params.getValue("min").content)
    }

    @Test
    fun fallsBackToAGenericCodeWhenTheBodyIsNotAMessage() = runTest {
        val api = api { respond("Bad gateway", HttpStatusCode.BadGateway) }

        val error = assertFailsWith<ApiException> { api.health() }
        assertEquals(EpiQuestApi.UNKNOWN_ERROR, error.body.code)
    }

    @Test
    fun forgetsTheTokenOnLogoutEvenIfTheSessionHadExpired() = runTest {
        val api = api { request ->
            when (request.url.encodedPath) {
                "/api/auth/mobile/login" ->
                    json("""{"user":$USER_JSON,"token":"secret-token","expiresAt":"2026-12-08T10:00:00.000Z"}""")
                else -> json("""{"code":"auth.unauthenticated"}""", HttpStatusCode.Unauthorized)
            }
        }
        api.login(LoginInput("mira@example.com", "dragonfire-42"))

        api.logout()

        assertFalse(api.isSignedIn)
        assertEquals("/api/auth/logout", requests.last().url.encodedPath)
        assertEquals("Bearer secret-token", requests.last().headers[HttpHeaders.Authorization])
    }
}
