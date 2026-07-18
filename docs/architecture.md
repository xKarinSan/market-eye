# Market Eye - Agent Architecture

## Agent-Memory Interaction Diagram

```mermaid
flowchart TB
    subgraph User["👤 User"]
        UI[Frontend UI]
    end

    subgraph Controller["Controller (plain code, not an agent)"]
        ColdStart{Cold-start\nguard}
        Pipeline[Fixed Pipeline\nresearch → advise → deliver]
        Scheduler[Scheduler\ndaily / weekly / biweekly]
    end

    subgraph Researcher["🔍 Researcher Agent (recall-optimized)"]
        Fetch[Fetch competitor pages]
        Compare[Compare content_hash\nvs last snapshot]
        Diff[Generate diff\nsummary via LLM]
    end

    subgraph Advisor["🧠 Advisor Agent (precision-optimized)"]
        Score[Score relevance\n+ materiality]
        Filter[Apply thresholds\n+ feedback patterns]
        Digest[Compose digest\nmarkdown]
    end

    subgraph Claude["Claude API (claude-sonnet-4-6)"]
        ToolUse[Tool-use pattern\nforced tool_choice]
    end

    subgraph Memory["💾 SQLite Long-Term Memory"]
        subgraph ConfigMem["Config Memory (User writes)"]
            businesses[(businesses)]
            competitors[(competitors)]
            signals[(signals)]
            sources[(competitor_sources)]
            config[(monitoring_config)]
        end

        subgraph StateMem["State Memory (Researcher writes)"]
            snapshots[(competitor_snapshots\nis_current flag)]
            run_log[(run_log)]
            candidates[(candidate_changes)]
        end

        subgraph HistoryMem["History Memory (Advisor writes)"]
            digests[(digests)]
            items[(digest_items)]
            history[(change_history)]
        end

        subgraph FeedbackMem["Feedback Memory (User + Advisor)"]
            feedback[(digest_feedback)]
            patterns[(feedback_patterns)]
        end
    end

    %% User interactions
    UI -- "onboarding:\ncompany, product,\ncustomer, geo" --> ConfigMem
    UI -- "dismiss / flag\ndigest items" --> feedback
    UI -. "manual trigger" .-> Pipeline
    Digest -- "deliver digest" --> UI

    %% Controller flow
    Scheduler --> ColdStart
    ColdStart -- "complete" --> Pipeline
    ColdStart -- "empty/incomplete" --> UI
    Pipeline --> Fetch

    %% Researcher reads
    ConfigMem -- "read: competitors\n+ sources" --> Fetch
    snapshots -- "read: last-known\nsnapshot" --> Compare

    %% Researcher flow
    Fetch --> Compare
    Compare -- "changed" --> Diff
    Diff --> ToolUse
    ToolUse -- "diff_summary" --> Diff

    %% Researcher writes (STATE - load-bearing)
    Diff -- "write: new snapshot\nis_current=TRUE" --> snapshots
    Diff -- "write: raw\ndetected change" --> candidates
    Fetch -- "write: run\nmetadata" --> run_log

    %% Handoff
    candidates -- "candidate_changes[]" --> Score

    %% Advisor reads
    ConfigMem -- "read: business identity\n+ thresholds" --> Score
    history -- "read: past\ndetections" --> Score
    patterns -- "read: learned\npreferences" --> Filter

    %% Advisor flow
    Score --> ToolUse
    ToolUse -- "relevance +\nmateriality scores" --> Score
    Score --> Filter
    Filter --> Digest

    %% Advisor writes (HISTORY)
    Digest -- "write: finalized\ndigest" --> digests
    Filter -- "write: scored\nchange items" --> items
    Filter -- "write: permanent\ndetection log" --> history

    %% Feedback loop
    feedback -- "aggregate into\npatterns" --> patterns

    %% Styling
    classDef agent fill:#e3f2fd,stroke:#1565c0,stroke-width:2px
    classDef memory fill:#fff3e0,stroke:#e65100,stroke-width:2px
    classDef controller fill:#f3e5f5,stroke:#6a1b9a,stroke-width:2px
    classDef user fill:#e8f5e9,stroke:#2e7d32,stroke-width:2px
    classDef llm fill:#fce4ec,stroke:#c62828,stroke-width:2px

    class Researcher agent
    class Advisor agent
    class Controller controller
    class User user
    class Claude llm
    class Memory memory
```

## Three Memory Write Paths

```mermaid
flowchart LR
    subgraph Writes["Memory Write Paths"]
        direction TB

        R["🔍 Researcher"] -- "snapshots\n(is_current=TRUE)" --> State["State Memory\n⚠️ load-bearing"]
        A["🧠 Advisor"] -- "change_history\ndigest_items" --> History["History Memory"]
        U["👤 User"] -- "competitors, sources\nthresholds, cadence" --> Config["Config Memory"]
        U -- "dismiss / flag" --> Feedback["Feedback Memory"]
        Feedback -- "aggregated\npatterns" -.-> A
    end

    style State fill:#ffcdd2,stroke:#c62828,stroke-width:3px
    style History fill:#fff3e0,stroke:#e65100
    style Config fill:#e8f5e9,stroke:#2e7d32
    style Feedback fill:#e3f2fd,stroke:#1565c0
```

> **⚠️ Load-bearing write:** If the Researcher fails to promote new snapshots to `is_current=TRUE`, change detection breaks on the next run — the system would compare against stale data and either miss changes or re-detect old ones.

## Pipeline Sequence

```mermaid
sequenceDiagram
    participant S as Scheduler
    participant C as Controller
    participant R as 🔍 Researcher
    participant A as 🧠 Advisor
    participant LLM as Claude API
    participant DB as SQLite Memory
    participant U as 👤 User

    S->>C: trigger (cron or manual)
    C->>DB: check onboarding status
    DB-->>C: complete ✓

    C->>R: run(business_id, run_id)

    loop For each competitor + source
        R->>DB: read competitors + sources
        R->>DB: read last snapshot (is_current=TRUE)
        R->>R: fetch current page
        R->>R: compare content_hash

        alt Content changed
            R->>LLM: generate diff_summary (tool-use)
            LLM-->>R: structured diff
            R->>DB: write new snapshot (is_current=TRUE)
            R->>DB: mark old snapshot (is_current=FALSE)
            R->>DB: write candidate_change
        end

        alt Source down
            R->>DB: log failure, continue
        end
    end

    R-->>C: candidate_changes[]

    C->>A: run(business_id, run_id, candidate_changes)

    A->>DB: read business identity + thresholds
    A->>DB: read feedback_patterns
    A->>DB: read change_history

    loop For each candidate_change
        A->>LLM: score relevance + materiality (tool-use)
        LLM-->>A: scores
        A->>A: apply feedback patterns
        A->>A: apply threshold filter
    end

    A->>DB: write change_history
    A->>DB: write digest + digest_items
    A-->>C: digest (markdown)

    C->>U: deliver digest (in-app)

    Note over U,DB: Feedback Loop
    U->>DB: dismiss / flag digest items
    DB->>DB: aggregate into feedback_patterns
    Note right of DB: Patterns adjust future\nAdvisor scoring (soft, not hard)
```

## Implementation Status

| # | Feature | Status | Agent |
|---|---------|--------|-------|
| 1 | Onboarding Flow | ✅ Done | — (LLM service) |
| 2 | Researcher Agent | Planned | Researcher |
| 3 | Advisor Agent + Digest | Planned | Advisor |
| 4 | Monitoring Pipeline | Planned | Controller |
| 5 | Feedback & Learning | Planned | Advisor + User |
| 6 | Config Management | Planned | User |
