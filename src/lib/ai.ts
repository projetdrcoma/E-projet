// IA helper for task enhancement
// Order of providers: Groq -> Local heuristic
// Providers enabled via environment variables.
// VITE_GROQ_API_KEY (Groq)

export interface TaskSuggestion {
  success: boolean;
  taskName?: string;
  description?: string;
  subtasks?: string[];
  error?: string;
  provider?: string;
}

export async function enhanceTask(description: string, currentName?: string): Promise<TaskSuggestion> {
  const text = description?.trim();
  if (!text) return { success: false, error: 'Aucune description fournie' };

  // 1. Try Groq API (recommended)
  const groqKey = (import.meta as unknown as { env?: Record<string, string> }).env?.VITE_GROQ_API_KEY || (window as unknown as Record<string, unknown>).__GROQ_API_KEY__ as string | undefined;
  if (groqKey) {
    try {
      const res = await fetch('https://api.groq.com/openai/v1/chat/completions', {
        method: 'POST',
        headers: {
          'Authorization': `Bearer ${groqKey}`,
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({
          model: 'llama3-8b-8192',
          response_format: { type: 'json_object' },
          messages: [
            {
              role: 'system',
              content: 'Tu es un expert en gestion de projet qui analyse des descriptions de tâches et propose des améliorations structurées. Réponds toujours en JSON valide sans markdown.'
            },
            {
              role: 'user',
              content: `Analyse cette tâche et améliore-la:

Description: ${text}
${currentName ? `Nom actuel: ${currentName}` : ''}

Réponds au format JSON suivant:
{
  "taskName": "Nom de tâche clair et concis",
  "description": "Description reformulée et détaillée",
  "subtasks": ["Étape 1", "Étape 2", "Étape 3"]
}`
            }
          ],
          max_tokens: 512,
          temperature: 0.7,
        }),
      });
      
      if (res.ok) {
        const json = await res.json();
        const content = json?.choices?.[0]?.message?.content?.trim();
        if (content) {
          try {
            const parsed = JSON.parse(content);
            return {
              success: true,
              taskName: parsed.taskName,
              description: parsed.description,
              subtasks: parsed.subtasks || [],
              provider: 'groq'
            };
          } catch (parseError: unknown) {
            console.warn('Failed to parse Groq response as JSON:', content);
          }
        }
      }
    } catch (e: unknown) {
      console.warn('Groq API error:', e instanceof Error ? e.message : String(e));
    }
  }

  // 2. Local heuristic fallback
  try {
    const words = text.split(/\s+/);
    const improvedName = currentName || (words.length > 3 ? words.slice(0, 3).join(' ') : text.substring(0, 30));
    
    const synonyms: Record<string, string[]> = {
      'important': ['crucial', 'essentiel', 'primordial'],
      'problème': ['défi', 'enjeu', 'difficulté'],
      'vérifier': ['contrôler', 'valider', 'examiner'],
      'modifier': ['ajuster', 'améliorer', 'optimiser'],
      'créer': ['développer', 'concevoir', 'élaborer'],
      'tester': ['évaluer', 'valider', 'vérifier']
    };
    
    let improvedDesc = text;
    Object.keys(synonyms).forEach(k => {
      const re = new RegExp(`\\b${k}\\b`, 'gi');
      if (re.test(improvedDesc)) {
        const pool = synonyms[k];
        improvedDesc = improvedDesc.replace(re, pool[Math.floor(Math.random() * pool.length)]);
      }
    });
    
    // Generate basic subtasks
    const baseSubtasks = [
      'Analyser les exigences',
      'Planifier l\'approche',
      'Réaliser le développement',
      'Effectuer les tests',
      'Valider les résultats'
    ];
    
    return {
      success: true,
      taskName: improvedName,
      description: improvedDesc,
      subtasks: baseSubtasks.slice(0, 3),
      provider: 'local'
    };
  } catch (e: unknown) {
    return { success: false, error: e instanceof Error ? e.message : String(e) };
  }
}

// Legacy function for backward compatibility
export async function paraphraseText(input: string): Promise<{ success: boolean; text?: string; error?: string; provider?: string }> {
  const result = await enhanceTask(input);
  if (result.success) {
    return {
      success: true,
      text: result.description,
      provider: result.provider
    };
  }
  return {
    success: false,
    error: result.error
  };
}

export default enhanceTask;
