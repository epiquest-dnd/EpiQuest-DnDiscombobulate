package dev.epiquest.android.ui

import androidx.compose.ui.semantics.SemanticsProperties
import androidx.compose.ui.test.SemanticsMatcher
import androidx.compose.ui.test.assert
import androidx.compose.ui.test.assertIsDisplayed
import androidx.compose.ui.test.isHeading
import androidx.compose.ui.test.junit4.accessibility.enableAccessibilityChecks
import androidx.compose.ui.test.junit4.createComposeRule
import androidx.compose.ui.test.onNodeWithContentDescription
import androidx.compose.ui.test.onNodeWithText
import androidx.compose.ui.test.performClick
import androidx.compose.ui.test.performScrollTo
import dev.epiquest.android.ui.theme.EpiQuestTheme
import dev.epiquest.shared.model.Message
import dev.epiquest.shared.model.User
import org.junit.Rule
import org.junit.Test
import org.junit.runner.RunWith
import org.robolectric.RobolectricTestRunner
import org.robolectric.annotation.GraphicsMode

@RunWith(RobolectricTestRunner::class)
@GraphicsMode(GraphicsMode.Mode.NATIVE)
class AuthScreenTest {
    @get:Rule
    val compose = createComposeRule()

    private fun show(state: AuthUiState, onSignIn: () -> Unit = {}) {
        compose.enableAccessibilityChecks()
        compose.setContent {
            EpiQuestTheme {
                AuthScreen(
                    state = state,
                    onEmailChange = {},
                    onPasswordChange = {},
                    onSignIn = onSignIn,
                    onSignOut = {},
                )
            }
        }
    }

    @Test
    fun showsTheSignInFormWithAHeading() {
        show(AuthUiState(apiStatus = ApiStatus.Online))

        compose.onNodeWithText("Sign in to roll").assert(isHeading())
        compose.onNodeWithText("Server online").assertIsDisplayed()
        compose.onNodeWithText("Email").assertIsDisplayed()
        compose.onNodeWithText("Sign in").performScrollTo().assertIsDisplayed()
    }

    @Test
    fun exposesThePasswordToggleToAccessibilityServices() {
        show(AuthUiState(apiStatus = ApiStatus.Online))

        compose.onNodeWithContentDescription("Show password")
            .assert(SemanticsMatcher.expectValue(SemanticsProperties.StateDescription, "Show"))
            .performClick()
        compose.onNodeWithContentDescription("Show password")
            .assert(SemanticsMatcher.expectValue(SemanticsProperties.StateDescription, "Hide"))
    }

    @Test
    fun announcesFieldAndServerErrors() {
        show(
            AuthUiState(
                apiStatus = ApiStatus.Online,
                emailError = Message(MessageCodes.EMAIL_REQUIRED),
                formError = Message("auth.invalidCredentials"),
            ),
        )

        compose.onNodeWithText("Email or password is incorrect.").assertIsDisplayed()
        compose.onNode(SemanticsMatcher.expectValue(SemanticsProperties.Error, "Enter your email."))
            .assertIsDisplayed()
    }

    @Test
    fun greetsASignedInUser() {
        show(
            AuthUiState(
                apiStatus = ApiStatus.Online,
                user = User(
                    id = "0190c1b2-7a7e-7cc1-9a3b-2f4d5e6f7a8b",
                    role = "user",
                    email = "mira@example.com",
                    displayName = "Mira",
                    locale = "en",
                    createdAt = "2026-12-01T10:00:00.000Z",
                    updatedAt = "2026-12-01T10:00:00.000Z",
                ),
            ),
        )

        compose.onNodeWithText("Welcome, Mira").assert(isHeading())
        compose.onNodeWithText("Sign out").performScrollTo().assertIsDisplayed()
    }
}
