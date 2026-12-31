package com.cosmos.explorer

import android.os.Bundle
import androidx.activity.ComponentActivity
import androidx.activity.compose.setContent
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.lazy.LazyColumn
import androidx.compose.foundation.lazy.items
import androidx.compose.material3.Button
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.OutlinedTextField
import androidx.compose.material3.Tab
import androidx.compose.material3.TabRow
import androidx.compose.material3.Text
import androidx.compose.material3.TextButton
import androidx.compose.runtime.Composable
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.rememberCoroutineScope
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.text.input.PasswordVisualTransformation
import androidx.compose.ui.unit.dp
import com.cosmos.explorer.ui.theme.CosmosAndroidTheme
import kotlinx.coroutines.launch

class MainActivity : ComponentActivity() {
    override fun onCreate(savedInstanceState: Bundle?) {
        super.onCreate(savedInstanceState)
        Api.init(applicationContext)
        setContent {
            CosmosAndroidTheme {
                App()
            }
        }
    }
}

@Composable
fun App() {
    var user by remember { mutableStateOf(Api.username) }
    val scope = rememberCoroutineScope()

    Column(modifier = Modifier.fillMaxSize().padding(24.dp)) {
        Text("Cosmos Explorer", style = MaterialTheme.typography.headlineMedium)
        if (user == null) {
            AuthScreen(onDone = { user = Api.username })
        } else {
            Row(
                modifier = Modifier.fillMaxWidth().padding(top = 8.dp),
                horizontalArrangement = Arrangement.SpaceBetween,
                verticalAlignment = Alignment.CenterVertically
            ) {
                Text("Signed in as $user")
                TextButton(onClick = { scope.launch { Api.logout(); user = null } }) {
                    Text("Sign out")
                }
            }
            var tab by remember { mutableStateOf(0) }
            TabRow(selectedTabIndex = tab) {
                Tab(selected = tab == 0, onClick = { tab = 0 }, text = { Text("Planets") })
                Tab(selected = tab == 1, onClick = { tab = 1 }, text = { Text("Community") })
                Tab(selected = tab == 2, onClick = { tab = 2 }, text = { Text("Favorites") })
            }
            when (tab) {
                0 -> PlanetList()
                1 -> Community()
                else -> Favorites()
            }
        }
    }
}

@Composable
fun AuthScreen(onDone: () -> Unit) {
    var registering by remember { mutableStateOf(false) }
    var name by remember { mutableStateOf("") }
    var password by remember { mutableStateOf("") }
    var error by remember { mutableStateOf("") }
    var busy by remember { mutableStateOf(false) }
    val scope = rememberCoroutineScope()

    Column(modifier = Modifier.padding(top = 24.dp), verticalArrangement = Arrangement.spacedBy(12.dp)) {
        Text(if (registering) "Create an account" else "Sign in", style = MaterialTheme.typography.titleLarge)
        OutlinedTextField(
            value = name,
            onValueChange = { name = it },
            label = { Text("Username") },
            singleLine = true,
            modifier = Modifier.fillMaxWidth()
        )
        OutlinedTextField(
            value = password,
            onValueChange = { password = it },
            label = { Text("Password") },
            singleLine = true,
            visualTransformation = PasswordVisualTransformation(),
            modifier = Modifier.fillMaxWidth()
        )
        if (error.isNotEmpty()) {
            Text(error, color = MaterialTheme.colorScheme.error)
        }
        Button(
            enabled = !busy,
            modifier = Modifier.fillMaxWidth(),
            onClick = {
                busy = true
                error = ""
                scope.launch {
                    try {
                        if (registering) Api.register(name.trim(), password) else Api.login(name.trim(), password)
                        onDone()
                    } catch (e: Exception) {
                        error = e.message ?: "Something went wrong"
                    }
                    busy = false
                }
            }
        ) {
            Text(if (registering) "Register" else "Sign in")
        }
        TextButton(onClick = { registering = !registering; error = "" }) {
            Text(if (registering) "I already have an account" else "Create a new account")
        }
    }
}

class Planet(val id: Int, val name: String, val type: String)

@Composable
fun PlanetList() {
    var planets by remember { mutableStateOf<List<Planet>>(emptyList()) }
    var favs by remember { mutableStateOf<Set<Int>>(emptySet()) }
    var message by remember { mutableStateOf("Loading...") }
    val scope = rememberCoroutineScope()

    LaunchedEffect(Unit) {
        try {
            val data = Api.request("GET", "/api/planets?limit=20").getJSONArray("data")
            planets = List(data.length()) { i ->
                val p = data.getJSONObject(i)
                Planet(p.getInt("id"), p.getString("name"), p.getString("type"))
            }
            favs = Api.favoriteIds("planets")
            message = ""
        } catch (e: Exception) {
            message = "Cannot reach the server: " + e.message
        }
    }

    Column(modifier = Modifier.padding(top = 8.dp)) {
        if (message.isNotEmpty()) Text(message)
        LazyColumn {
            items(planets) { planet ->
                val liked = planet.id in favs
                Row(
                    modifier = Modifier.fillMaxWidth(),
                    horizontalArrangement = Arrangement.SpaceBetween,
                    verticalAlignment = Alignment.CenterVertically
                ) {
                    Text(planet.name + " - " + planet.type)
                    TextButton(onClick = {
                        favs = if (liked) favs - planet.id else favs + planet.id
                        scope.launch {
                            try {
                                Api.setFavorite("planets", planet.id, !liked)
                                message = ""
                            } catch (e: Exception) {
                                favs = if (liked) favs + planet.id else favs - planet.id
                                message = e.message ?: "Something went wrong"
                            }
                        }
                    }) {
                        Text(if (liked) "\u2665" else "\u2661", style = MaterialTheme.typography.titleLarge)
                    }
                }
            }
        }
    }
}
