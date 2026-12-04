package ai.octryx.capisco.stage;

import org.springframework.security.access.AccessDeniedException;

/** The object is marked for other stages (StageService) - here it does not exist at run time. */
public class NotOnThisStageException extends AccessDeniedException {
    public NotOnThisStageException(String what) {
        super(what + " is not available on this stage");
    }
}
