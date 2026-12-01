package dev.epiquest.android

import android.os.Bundle
import androidx.activity.ComponentActivity
import androidx.activity.compose.rememberLauncherForActivityResult
import androidx.activity.compose.setContent
import androidx.activity.result.contract.ActivityResultContracts
import androidx.activity.enableEdgeToEdge
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.getValue
import androidx.lifecycle.compose.collectAsStateWithLifecycle
import androidx.lifecycle.viewmodel.compose.viewModel
import androidx.lifecycle.viewmodel.initializer
import androidx.lifecycle.viewmodel.viewModelFactory
import dev.epiquest.android.ui.AuthScreen
import dev.epiquest.android.ui.AuthViewModel
import dev.epiquest.android.ui.theme.EpiQuestTheme
import dev.epiquest.shared.api.EpiQuestApi

class MainActivity : ComponentActivity() {
    override fun onCreate(savedInstanceState: Bundle?) {
        super.onCreate(savedInstanceState)
        enableEdgeToEdge()
        setContent {
            EpiQuestTheme {
                val viewModel: AuthViewModel = viewModel(
                    factory = viewModelFactory {
                        initializer { AuthViewModel(EpiQuestApi(BuildConfig.API_BASE_URL)) }
                    },
                )
                val state by viewModel.state.collectAsStateWithLifecycle()
                val localNetwork = rememberLauncherForActivityResult(
                    ActivityResultContracts.RequestPermission(),
                ) { viewModel.checkHealth() }
                LaunchedEffect(Unit) {
                    if (LocalNetwork.needsPermission(this@MainActivity, BuildConfig.API_BASE_URL)) {
                        localNetwork.launch(LocalNetwork.PERMISSION)
                    }
                }
                AuthScreen(
                    state = state,
                    onEmailChange = viewModel::onEmailChange,
                    onPasswordChange = viewModel::onPasswordChange,
                    onSignIn = viewModel::signIn,
                    onSignOut = viewModel::signOut,
                )
            }
        }
    }
}
