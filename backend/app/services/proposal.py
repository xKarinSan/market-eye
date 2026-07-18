import anthropic


TOOLS = [
    {
        "name": "propose_competitors",
        "description": "Propose competitors and monitoring sources for a business",
        "input_schema": {
            "type": "object",
            "properties": {
                "competitors": {
                    "type": "array",
                    "items": {
                        "type": "object",
                        "properties": {
                            "name": {"type": "string"},
                            "website": {"type": "string"},
                            "reasoning": {"type": "string"},
                            "sources": {
                                "type": "array",
                                "items": {
                                    "type": "object",
                                    "properties": {
                                        "signal_type": {
                                            "type": "string",
                                            "enum": [
                                                "pricing",
                                                "product_launch",
                                                "messaging",
                                            ],
                                        },
                                        "url": {"type": "string"},
                                    },
                                    "required": ["signal_type", "url"],
                                },
                            },
                        },
                        "required": ["name", "website", "reasoning", "sources"],
                    },
                }
            },
            "required": ["competitors"],
        },
    }
]

SYSTEM_PROMPT = """You are a competitive intelligence analyst. Given a business profile, \
propose 3-6 direct competitors that the business should monitor.

For each competitor, provide:
- The company name
- Their website (URL without protocol)
- A brief reasoning for why they are a competitor
- Source URLs to monitor for each signal type:
  - pricing: their pricing page URL
  - product_launch: their changelog, blog, or product updates page URL
  - messaging: their homepage URL

Base your proposals on your knowledge of the industry and market landscape. \
Provide real, accurate company names and URLs when possible."""


async def propose_competitors(business: dict) -> list[dict]:
    """Call Claude to propose competitors for a business."""
    parts = [f"Company: {business['company_name']}"]
    if business.get("domain"):
        parts.append(f"Business Domain: {business['domain']}")
    if business.get("industry"):
        parts.append(f"Industry: {business['industry']}")
    parts.append(f"Product/Service: {business['product_service']}")
    if business.get("ideal_customer"):
        parts.append(f"Ideal Customer: {business['ideal_customer']}")
    if business.get("operating_geo"):
        parts.append(f"Operating Geography: {business['operating_geo']}")

    user_message = (
        "Here is the business profile:\n\n"
        + "\n".join(parts)
        + "\n\nPropose 3-6 competitors to monitor, with source URLs for each signal type."
    )

    client = anthropic.Anthropic()
    response = client.messages.create(
        model="claude-sonnet-4-6",
        max_tokens=4096,
        system=SYSTEM_PROMPT,
        tools=TOOLS,
        tool_choice={"type": "tool", "name": "propose_competitors"},
        messages=[{"role": "user", "content": user_message}],
    )

    # Extract tool use result
    for block in response.content:
        if block.type == "tool_use" and block.name == "propose_competitors":
            return block.input.get("competitors", [])

    return []
