import { NextResponse } from "next/server";
import { createClient } from "@/lib/supabase/server";

export async function POST(request: Request) {
  try {
    // 1. Create the authenticated Supabase client.
    const supabase = await createClient();

    // 2. Authenticate the requesting user.
    const {
      data: { user },
      error: authError,
    } = await supabase.auth.getUser();

    if (authError || !user) {
      return NextResponse.json(
        { success: false, error: "Unauthorized access." },
        { status: 401 }
      );
    }

    // 3. Parse the request body.
    const body = await request.json().catch(() => null);

    if (!body || !Array.isArray(body.ids)) {
      return NextResponse.json(
        {
          success: false,
          error: "Please provide an array of listing IDs.",
        },
        { status: 400 }
      );
    }

    const ids: unknown[] = body.ids;

    if (ids.length === 0) {
      return NextResponse.json(
        {
          success: false,
          error: "Select at least one listing to delete.",
        },
        { status: 400 }
      );
    }

    if (ids.length > 50) {
      return NextResponse.json(
        {
          success: false,
          error: "You can delete a maximum of 50 listings at a time.",
        },
        { status: 400 }
      );
    }

    // 4. Validate UUIDs.
    const uuidRegex =
      /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

    if (
      !ids.every(
        (id): id is string =>
          typeof id === "string" && uuidRegex.test(id)
      )
    ) {
      return NextResponse.json(
        {
          success: false,
          error: "One or more listing IDs are invalid.",
        },
        { status: 400 }
      );
    }

    // 5. Reject duplicate IDs.
    const uniqueIds = new Set(ids);

    if (uniqueIds.size !== ids.length) {
      return NextResponse.json(
        {
          success: false,
          error: "Duplicate listing IDs are not allowed.",
        },
        { status: 400 }
      );
    }

    // 6. Execute the atomic PostgreSQL function.
    // The authenticated client ensures auth.uid() identifies the seller.
    const { data, error } = await supabase.rpc(
      "delete_seller_listings",
      {
        p_listing_ids: ids,
      }
    );

    if (error) {
      console.error("Listing deletion RPC error:", error);

      // Return safe, actionable errors without exposing database details.
      const message = error.message || "";

      if (
        message.includes("Unauthorized") ||
        message.includes("JWT")
      ) {
        return NextResponse.json(
          {
            success: false,
            error: "Your session has expired. Please sign in again.",
          },
          { status: 401 }
        );
      }

      if (
        message.includes("not found") ||
        message.includes("do not belong to you")
      ) {
        return NextResponse.json(
          {
            success: false,
            error:
              "One or more listings could not be found or do not belong to you.",
          },
          { status: 403 }
        );
      }

      if (
        message.includes("Sold or in-escrow")
      ) {
        return NextResponse.json(
          {
            success: false,
            error:
              "Sold or in-escrow listings cannot be deleted.",
          },
          { status: 409 }
        );
      }

      if (
        message.includes("No listing IDs") ||
        message.includes("Maximum 50") ||
        message.includes("Duplicate listing IDs") ||
        message.includes("Invalid listing IDs")
      ) {
        return NextResponse.json(
          {
            success: false,
            error: message,
          },
          { status: 400 }
        );
      }

      return NextResponse.json(
        {
          success: false,
          error:
            "We couldn't delete the selected listings. Please try again.",
        },
        { status: 500 }
      );
    }

    // 7. Return the actual result.
    return NextResponse.json(
      {
        success: true,
        message: data?.message ?? "Listings deleted successfully.",
        deleted_count: data?.deleted_count ?? 0,
      },
      { status: 200 }
    );
  } catch (error) {
    console.error("Listing deletion route error:", error);

    return NextResponse.json(
      {
        success: false,
        error: "An unexpected server error occurred.",
      },
      { status: 500 }
    );
  }
}