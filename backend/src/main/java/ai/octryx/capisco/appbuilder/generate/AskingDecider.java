package ai.octryx.capisco.appbuilder.generate;

import ai.octryx.capisco.appbuilder.generate.GeneratePlanner.Answer;

import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;

/**
 * Built-in decider without a model: open choices get the first option with low confidence, so the user sees them as
 * questions. A single option is decided outright.
 */
final class AskingDecider implements GeneratePlanner.Decider {

    @Override
    public Map<String, Answer> ask(String state, Map<String, Map<String, Object>> questions) {
        Map<String, Answer> out = new LinkedHashMap<>();
        questions.forEach((id, question) -> {
            if (!(question.get("criteria") instanceof Map<?, ?> criteria) || criteria.isEmpty()) {
                // A yes/no question ("is this a request for data?"): assume it is and let the rules decide.
                out.put(id, new Answer("yes", 1.0, Map.of("yes", 1.0)));
                return;
            }
            List<String> keys = criteria.keySet().stream().map(String::valueOf).toList();
            double share = 1.0 / keys.size();
            Map<String, Double> probabilities = new LinkedHashMap<>();
            keys.forEach(key -> probabilities.put(key, share));
            out.put(id, new Answer(keys.get(0), share, probabilities));
        });
        return out;
    }
}
