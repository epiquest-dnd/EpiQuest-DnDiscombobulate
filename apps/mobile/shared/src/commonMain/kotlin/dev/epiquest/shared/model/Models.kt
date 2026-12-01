package dev.epiquest.shared.model

import kotlinx.serialization.Serializable
import kotlinx.serialization.json.JsonObject
import kotlinx.serialization.json.JsonPrimitive

@Serializable
data class Message(
    val code: String,
    val params: Map<String, JsonPrimitive> = emptyMap(),
)

@Serializable
data class Health(val status: String)

@Serializable
data class User(
    val id: String,
    val role: String,
    val email: String,
    val displayName: String,
    val locale: String,
    val preferences: JsonObject = JsonObject(emptyMap()),
    val createdAt: String,
    val updatedAt: String,
)

@Serializable
data class LoginInput(val email: String, val password: String)

@Serializable
data class RegisterInput(
    val email: String,
    val password: String,
    val displayName: String,
    val locale: String? = null,
)

@Serializable
data class MobileSession(
    val user: User,
    val token: String,
    val expiresAt: String,
)
