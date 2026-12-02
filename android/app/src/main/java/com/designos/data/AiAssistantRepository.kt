package com.designos.data

import com.designos.model.DesignNode
import com.designos.util.NetworkMonitor

sealed class AiResult {
    data class Success(val generatedNodes: List<DesignNode>) : AiResult()
    data class Offline(val message: String) : AiResult()
    data class Error(val message: String) : AiResult()
}

class AiAssistantRepository(
    private val networkMonitor: NetworkMonitor
) {
    suspend fun generateOptionalCloudUi(prompt: String): AiResult {
        if (!networkMonitor.isOnline()) {
            return AiResult.Offline(
                "AI generation is an optional online feature and requires an internet connection. All Walid Design Kit editing, vector, prototyping, and export tools remain available offline."
            )
        }
        return AiResult.Error("Configure your optional backend endpoint to invoke cloud AI for: $prompt")
    }
}
