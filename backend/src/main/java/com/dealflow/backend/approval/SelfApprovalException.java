package com.dealflow.backend.approval;

public class SelfApprovalException extends RuntimeException {

    public SelfApprovalException(Long dealId) {
        super("You created or requested this for deal " + dealId
                + ", so someone else has to decide it.");
    }
}
