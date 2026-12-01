package dev.epiquest.android

import org.junit.Assert.assertFalse
import org.junit.Assert.assertTrue
import org.junit.Test

class LocalNetworkTest {
    @Test
    fun treatsTheEmulatorHostAndPrivateAddressesAsLocal() {
        assertTrue(LocalNetwork.isLocal("http://10.0.2.2:3000/"))
        assertTrue(LocalNetwork.isLocal("http://localhost:3000/"))
        assertTrue(LocalNetwork.isLocal("http://192.168.1.20:3000/"))
        assertTrue(LocalNetwork.isLocal("http://172.20.60.53:3000/"))
    }

    @Test
    fun treatsPublicAddressesAsRemote() {
        assertFalse(LocalNetwork.isLocal("https://159.173.138.75:8443/"))
        assertFalse(LocalNetwork.isLocal("https://172.32.0.1/"))
        assertFalse(LocalNetwork.isLocal("not a url"))
    }
}
