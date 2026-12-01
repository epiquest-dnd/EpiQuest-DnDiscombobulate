package dev.epiquest.shared.api

import dev.epiquest.shared.model.Health
import dev.epiquest.shared.model.LoginInput
import dev.epiquest.shared.model.Message
import dev.epiquest.shared.model.MobileSession
import dev.epiquest.shared.model.RegisterInput
import dev.epiquest.shared.model.User
import io.ktor.client.HttpClient
import io.ktor.client.call.body
import io.ktor.client.engine.HttpClientEngine
import io.ktor.client.plugins.contentnegotiation.ContentNegotiation
import io.ktor.client.plugins.defaultRequest
import io.ktor.client.request.HttpRequestBuilder
import io.ktor.client.request.bearerAuth
import io.ktor.client.request.get
import io.ktor.client.request.post
import io.ktor.client.request.setBody
import io.ktor.client.statement.HttpResponse
import io.ktor.http.ContentType
import io.ktor.http.contentType
import io.ktor.http.isSuccess
import io.ktor.serialization.kotlinx.json.json
import kotlinx.serialization.json.Json

class ApiException(val status: Int, val body: Message) : Exception(body.code)

interface TokenStore {
    var token: String?
}

class InMemoryTokenStore : TokenStore {
    override var token: String? = null
}

class EpiQuestApi(
    baseUrl: String,
    private val tokenStore: TokenStore = InMemoryTokenStore(),
    engine: HttpClientEngine? = null,
) {
    private val json = Json {
        ignoreUnknownKeys = true
        explicitNulls = false
    }

    private val client: HttpClient = run {
        val configure: io.ktor.client.HttpClientConfig<*>.() -> Unit = {
            expectSuccess = false
            install(ContentNegotiation) { json(json) }
            defaultRequest { url(baseUrl.trimEnd('/') + "/api/") }
        }
        if (engine == null) HttpClient(configure) else HttpClient(engine, configure)
    }

    val isSignedIn: Boolean
        get() = tokenStore.token != null

    suspend fun health(): Health = client.get("health").read()

    suspend fun login(input: LoginInput): MobileSession =
        client.post("auth/mobile/login") { jsonBody(input) }.read<MobileSession>().also(::remember)

    suspend fun register(input: RegisterInput): MobileSession =
        client.post("auth/mobile/register") { jsonBody(input) }.read<MobileSession>().also(::remember)

    suspend fun me(): User = client.get("users/me") { authenticate() }.read()

    suspend fun logout() {
        try {
            val response = client.post("auth/logout") { authenticate() }
            if (!response.status.isSuccess() && response.status.value != 401) {
                throw ApiException(response.status.value, response.message())
            }
        } finally {
            tokenStore.token = null
        }
    }

    fun close() = client.close()

    private fun remember(session: MobileSession) {
        tokenStore.token = session.token
    }

    private fun HttpRequestBuilder.authenticate() {
        tokenStore.token?.let { bearerAuth(it) }
    }

    private inline fun <reified T> HttpRequestBuilder.jsonBody(value: T) {
        contentType(ContentType.Application.Json)
        setBody(value)
    }

    private suspend inline fun <reified T> HttpResponse.read(): T {
        if (!status.isSuccess()) {
            throw ApiException(status.value, message())
        }
        return body()
    }

    private suspend fun HttpResponse.message(): Message =
        runCatching { body<Message>() }.getOrElse { Message(UNKNOWN_ERROR) }

    companion object {
        const val UNKNOWN_ERROR = "server.internalError"
    }
}
