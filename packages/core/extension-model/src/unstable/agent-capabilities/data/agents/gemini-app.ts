import type { Agent } from "../../schema.js";

export const geminiAppAgent = {
  id: "gemini-app",
  name: "Gemini app",
  vendor: "Google",
  homepage: "https://gemini.google.com",
  interfaces: ["chat", "hosted-agent"],
  family: "gemini",
  profile: {
    identity: {
      product: "Gemini",
      surface: "Hosted chat",
      edition: null,
      ownership: null,
      modelProviders: null,
    },
    review: {
      claimScope:
        "Product identity and the specific capability or lifecycle changes described in this review; other capability evidence is retained separately.",
      reviewedAt: "2026-10-01",
      sources: [
        "https://support.google.com/gemini/answer/17094296?co=GENIE.Platform%3DDesktop&hl=en",
      ],
      conditions: [],
      limitations: [
        "Skills apply to ordinary chats and Spark; personal-account rollout is staged and excludes work/school accounts.",
        "This review does not renew historical AXM runtime verification.",
      ],
    },
    lifecycleQualifications: [],
  },
  rootDir: null,
  installTarget: {
    kind: "hosted",
    delivery: ["upload"],
    artifact: "skill-file-or-zip",
    instructions:
      "Run axm lint to validate the skill, then open Gemini Customize > Skills > Create > Upload and select SKILL.md or a ZIP with SKILL.md at the root.",
    docs: "https://support.google.com/gemini/answer/17094296?hl=en",
  },
  lifecycle: {
    state: "active",
  },
  detection: {
    project: {
      markers: [],
    },
    user: {
      markers: [],
    },
  },
  docs: [
    {
      label: "Create and manage skills for Gemini Apps",
      url: "https://support.google.com/gemini/answer/17094296?hl=en",
    },
    {
      label: "Connected Apps in Gemini",
      url: "https://support.google.com/gemini/answer/13695044?co=GENIE.Platform%3DDesktop&hl=en",
    },
  ],
  capabilities: {
    skill: {
      native: {
        availability: {
          via: "native",
        },
        vendorStatus: {
          state: "active",
        },
        notes:
          "Gemini Apps can use skills in chats and tasks. Google also documents skill sharing for work and school accounts.",
        docs: [],
        sources: ["https://support.google.com/gemini/answer/17094296?hl=en"],
        scopes: ["user"],
        standardsCompliance: "full",
        convention: "hosted",
        review: {
          reviewedAt: "2027-01-01",
          sources: [
            "https://support.google.com/gemini/answer/17094296?co=GENIE.Platform%3DDesktop&hl=en",
          ],
          claimScope:
            "Gemini Apps uses skills in chats and tasks. Desktop upload accepts SKILL.md directly or at the root of a folder or ZIP. Google documents sharing for work and school accounts.",
          conditions: ["Use Customize > Skills > Create > Upload in the desktop web interface."],
          limitations: [
            "The guide does not establish availability for every account or a separate Spark contract. No upload was tested.",
          ],
        },
      },
      axm: {
        status: "supported",
        writer: null,
      },
    },
    "mcp-server": {
      native: {
        availability: {
          via: "native",
        },
        vendorStatus: {
          state: "active",
        },
        notes:
          "Gemini Spark accepts remote MCP server URLs as custom Connected Apps; Spark eligibility restrictions apply.",
        docs: [],
        sources: [
          "https://support.google.com/gemini/answer/13695044?co=GENIE.Platform%3DDesktop&hl=en",
        ],
        scopes: ["user"],
        standardsCompliance: "full",
        convention: "hosted",
        transports: ["http"],
        locations: [],
        entryDialect: null,
      },
      axm: {
        status: "unsupported",
        reason: "Gemini Connected App setup is hosted and UI-mediated.",
        writer: null,
      },
    },
    subagent: {
      native: {
        availability: {
          via: "unknown",
        },
        vendorStatus: {
          state: "active",
        },
        notes: "No scoped primary-source evidence establishes absence of this capability.",
        docs: [],
        sources: [],
      },
      axm: {
        status: "unsupported",
        writer: null,
      },
    },
    hook: {
      native: {
        availability: {
          via: "unknown",
        },
        vendorStatus: {
          state: "active",
        },
        notes: "No scoped primary-source evidence establishes absence of this capability.",
        docs: [],
        sources: [],
      },
      axm: {
        status: "unsupported",
        writer: null,
      },
    },
  },
  instructions: {
    native: {
      availability: {
        via: "unknown",
      },
      vendorStatus: {
        state: "active",
      },
      notes: "No scoped primary-source evidence establishes absence of this capability.",
      docs: [],
      sources: [],
    },
    axm: {
      status: "unsupported",
      writer: null,
    },
  },
  permissions: {
    native: {
      availability: {
        via: "unknown",
      },
      vendorStatus: {
        state: "active",
      },
      notes: "No scoped primary-source evidence establishes absence of this capability.",
      docs: [],
      sources: [],
    },
    axm: {
      status: "unsupported",
      writer: null,
    },
  },
} as const satisfies Agent;
