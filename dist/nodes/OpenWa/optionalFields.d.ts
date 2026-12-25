import type { INodeProperties } from 'n8n-workflow';
/**
 * The node's optional fields, declared once.
 *
 * Node versions 1 and 2 show them at the top level, which is what `legacy` holds.
 * Version 3 keeps them in collections, built with `asOption`, and gives the few that
 * are the subject of their operation a declaration of its own in the node file.
 *
 * A node saved in a workflow keeps its version, and n8n drops every parameter that the
 * description does not declare for that version. The top-level form therefore has to
 * stay declared for as long as such nodes exist: without it a saved caption, proxy or
 * mute date is lost without an error.
 */
declare const fields: {
    sessionConfig: {
        displayName: string;
        name: string;
        type: "json";
        default: string;
        displayOptions: {
            show: {
                resource: string[];
                operation: string[];
            };
        };
        description: string;
    };
    proxyUrl: {
        displayName: string;
        name: string;
        type: "string";
        default: string;
        placeholder: string;
        displayOptions: {
            show: {
                resource: string[];
                operation: string[];
            };
        };
        description: string;
    };
    messageIdempotencyKey: {
        displayName: string;
        name: string;
        type: "string";
        default: string;
        displayOptions: {
            show: {
                resource: string[];
                operation: string[];
            };
        };
        description: string;
    };
    caption: {
        displayName: string;
        name: string;
        type: "string";
        default: string;
        displayOptions: {
            show: {
                resource: string[];
                operation: string[];
            };
        };
        description: string;
    };
    filename: {
        displayName: string;
        name: string;
        type: "string";
        default: string;
        placeholder: string;
        displayOptions: {
            show: {
                resource: string[];
                operation: string[];
            };
        };
        description: string;
    };
    locationName: {
        displayName: string;
        name: string;
        type: "string";
        default: string;
        displayOptions: {
            show: {
                resource: string[];
                operation: string[];
            };
        };
        description: string;
    };
    locationAddress: {
        displayName: string;
        name: string;
        type: "string";
        default: string;
        placeholder: string;
        displayOptions: {
            show: {
                resource: string[];
                operation: string[];
            };
        };
        description: string;
    };
    sendQuotedMessageId: {
        displayName: string;
        name: string;
        type: "string";
        default: string;
        placeholder: string;
        displayOptions: {
            show: {
                resource: string[];
                operation: string[];
            };
        };
        description: string;
    };
    mentions: {
        displayName: string;
        name: string;
        type: "string";
        default: string;
        placeholder: string;
        displayOptions: {
            show: {
                resource: string[];
                operation: string[];
            };
        };
        description: string;
    };
    buttonText: {
        displayName: string;
        name: string;
        type: "string";
        default: string;
        displayOptions: {
            show: {
                resource: string[];
                operation: string[];
            };
        };
        description: string;
    };
    pollVoteOptions: {
        displayName: string;
        name: string;
        type: "string";
        default: string;
        placeholder: string;
        displayOptions: {
            show: {
                resource: string[];
                operation: string[];
            };
        };
        description: string;
    };
    productBody: {
        displayName: string;
        name: string;
        type: "string";
        typeOptions: {
            rows: number;
        };
        default: string;
        displayOptions: {
            show: {
                resource: string[];
                operation: string[];
            };
        };
        description: string;
    };
    emoji: {
        displayName: string;
        name: string;
        type: "string";
        default: string;
        placeholder: string;
        displayOptions: {
            show: {
                resource: string[];
                operation: string[];
            };
        };
        description: string;
    };
    batchId: {
        displayName: string;
        name: string;
        type: "string";
        default: string;
        displayOptions: {
            show: {
                resource: string[];
                operation: string[];
            };
        };
        description: string;
    };
    sendTemplateId: {
        displayName: string;
        name: string;
        type: "options";
        typeOptions: {
            loadOptionsMethod: string;
            loadOptionsDependsOn: string[];
        };
        default: string;
        displayOptions: {
            show: {
                resource: string[];
                operation: string[];
            };
        };
        description: string;
    };
    sendTemplateName: {
        displayName: string;
        name: string;
        type: "string";
        default: string;
        displayOptions: {
            show: {
                resource: string[];
                operation: string[];
            };
        };
        description: string;
    };
    templateVars: {
        displayName: string;
        name: string;
        type: "json";
        default: string;
        displayOptions: {
            show: {
                resource: string[];
                operation: string[];
            };
        };
        description: string;
    };
    contactLastName: {
        displayName: string;
        name: string;
        type: "string";
        default: string;
        displayOptions: {
            show: {
                resource: string[];
                operation: string[];
            };
        };
        description: string;
    };
    groupIdempotencyKey: {
        displayName: string;
        name: string;
        type: "string";
        default: string;
        displayOptions: {
            show: {
                resource: string[];
                operation: string[];
            };
        };
        description: string;
    };
    groupDescription: {
        displayName: string;
        name: string;
        type: "string";
        typeOptions: {
            rows: number;
        };
        default: string;
        displayOptions: {
            show: {
                resource: string[];
                operation: string[];
            };
        };
        description: string;
    };
    groupMemberLabel: {
        displayName: string;
        name: string;
        type: "string";
        default: string;
        placeholder: string;
        displayOptions: {
            show: {
                resource: string[];
                operation: string[];
            };
        };
        description: string;
    };
    groupRequestParticipants: {
        displayName: string;
        name: string;
        type: "string";
        default: string;
        placeholder: string;
        displayOptions: {
            show: {
                resource: string[];
                operation: string[];
            };
        };
        description: string;
    };
    webhookSecret: {
        displayName: string;
        name: string;
        type: "string";
        typeOptions: {
            password: true;
        };
        default: string;
        displayOptions: {
            show: {
                resource: string[];
                operation: string[];
            };
        };
        description: string;
    };
    readMessageIds: {
        displayName: string;
        name: string;
        type: "string";
        default: string;
        placeholder: string;
        displayOptions: {
            show: {
                resource: string[];
                operation: string[];
            };
        };
        description: string;
    };
    muteUntil: {
        displayName: string;
        name: string;
        type: "dateTime";
        default: string;
        displayOptions: {
            show: {
                resource: string[];
                operation: string[];
            };
        };
        description: string;
    };
    profileStatus: {
        displayName: string;
        name: string;
        type: "string";
        default: string;
        displayOptions: {
            show: {
                resource: string[];
                operation: string[];
            };
        };
        description: string;
    };
    statusBackgroundColor: {
        displayName: string;
        name: string;
        type: "color";
        default: string;
        displayOptions: {
            show: {
                resource: string[];
                operation: string[];
            };
        };
        description: string;
    };
    statusCaption: {
        displayName: string;
        name: string;
        type: "string";
        default: string;
        displayOptions: {
            show: {
                resource: string[];
                operation: string[];
            };
        };
        description: string;
    };
    statusRecipients: {
        displayName: string;
        name: string;
        type: "string";
        default: string;
        placeholder: string;
        displayOptions: {
            show: {
                resource: string[];
                operation: string[];
            };
        };
        description: string;
    };
    statusIdempotencyKey: {
        displayName: string;
        name: string;
        type: "string";
        default: string;
        displayOptions: {
            show: {
                resource: string[];
                operation: string[];
            };
        };
        description: string;
    };
    templateHeader: {
        displayName: string;
        name: string;
        type: "string";
        default: string;
        displayOptions: {
            show: {
                resource: string[];
                operation: string[];
            };
        };
        description: string;
    };
    templateFooter: {
        displayName: string;
        name: string;
        type: "string";
        default: string;
        displayOptions: {
            show: {
                resource: string[];
                operation: string[];
            };
        };
        description: string;
    };
    channelDescription: {
        displayName: string;
        name: string;
        type: "string";
        typeOptions: {
            rows: number;
        };
        default: string;
        displayOptions: {
            show: {
                resource: string[];
                operation: string[];
            };
        };
        description: string;
    };
    ruleConditions: {
        displayName: string;
        name: string;
        type: "json";
        default: string;
        displayOptions: {
            show: {
                resource: string[];
                operation: string[];
            };
        };
        description: string;
    };
    callLinkStartTime: {
        displayName: string;
        name: string;
        type: "dateTime";
        default: string;
        displayOptions: {
            show: {
                resource: string[];
                operation: string[];
            };
        };
        description: string;
    };
};
type FieldKey = keyof typeof fields;
/** The node versions that keep them in collections. A new version joins this list. */
export declare const COLLECTION_VERSIONS: number[];
/** The fields as node versions 1 and 2 show them. */
export declare const legacy: Record<FieldKey, INodeProperties>;
/**
 * A field as an entry of a version 3 collection, offered for the operations the field
 * applies to, so one collection can serve every operation of a resource.
 */
export declare function asOption(key: FieldKey, overrides?: Partial<INodeProperties>): INodeProperties;
export {};
