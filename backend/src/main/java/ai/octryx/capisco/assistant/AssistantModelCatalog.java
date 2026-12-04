package ai.octryx.capisco.assistant;

import org.springframework.beans.factory.annotation.Value;
import org.springframework.stereotype.Component;
import java.util.*;

/**
 * Fixed server aliases; client input never supplies a provider ID or route.
 * Labels and regions are display text only, renamable with {@code APP_ASSISTANT_MODEL_LABELS}.
 */
@Component
public class AssistantModelCatalog {
    public record Model(String alias, String label, String region,boolean supportsTemperature) {}
    public static final List<Model> BUILT_IN=List.of(
        new Model("default","Default model","Gateway",true),
        new Model("reasoning","Reasoning model","Gateway",true),
        new Model("fast","Fast model","Gateway",false),
        new Model("local","Local model","Self-hosted",true));
    private static volatile List<Model> models=BUILT_IN;
    private final Set<String> approved;
    public AssistantModelCatalog(@Value("${APP_ASSISTANT_APPROVED_MODELS:}") String aliases) {this(aliases,"");}
    @org.springframework.beans.factory.annotation.Autowired
    public AssistantModelCatalog(@Value("${APP_ASSISTANT_APPROVED_MODELS:}") String aliases,
                                 @Value("${APP_ASSISTANT_MODEL_LABELS:}") String labels) {
        if(!labels.isBlank())models=relabel(labels);
        var values=new LinkedHashSet<String>();
        for(String alias:aliases.split(","))if(!alias.isBlank()){model(alias.trim());values.add(alias.trim());}
        approved=Set.copyOf(values);
    }
    /** Applies {@code alias=Label|Region} overrides to the built-in models; unknown aliases are rejected. */
    static List<Model> relabel(String labels) {
        var out=new ArrayList<>(BUILT_IN);
        for(String entry:labels.split(",")) {
            if(entry.isBlank())continue;
            int eq=entry.indexOf('=');
            if(eq<1)throw new IllegalArgumentException("assistant.modelLabelInvalid");
            String alias=entry.substring(0,eq).trim();String[] text=entry.substring(eq+1).split("\\|",2);
            int i=BUILT_IN.indexOf(builtIn(alias));Model m=out.get(i);
            String label=text[0].isBlank()?m.label():text[0].trim();
            String region=text.length<2||text[1].isBlank()?m.region():text[1].trim();
            out.set(i,new Model(m.alias(),label,region,m.supportsTemperature()));
        }
        return List.copyOf(out);
    }
    private static Model builtIn(String alias) {
        return BUILT_IN.stream().filter(m->m.alias().equals(alias)).findFirst()
            .orElseThrow(()->new IllegalArgumentException("assistant.modelDenied"));
    }
    public static List<Model> models(){return models;}
    public static Model model(String alias) {
        return models.stream().filter(m->m.alias().equals(alias)).findFirst()
            .orElseThrow(()->new IllegalArgumentException("assistant.modelDenied"));
    }
    public Set<String> approved(){return approved;}
}
