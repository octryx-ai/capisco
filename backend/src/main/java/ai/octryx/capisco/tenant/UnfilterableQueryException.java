package ai.octryx.capisco.tenant;

/** A query whose tenant condition cannot be placed, asked by a tenant-restricted caller; refused rather than run unfiltered. */
public class UnfilterableQueryException extends RuntimeException {

    public UnfilterableQueryException(String message) {
        super(message);
    }
}
