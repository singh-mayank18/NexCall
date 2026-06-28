import FriendRequest from "../models/FriendRequests.model.js";
import User from "../models/user.model.js";

const ML_SERVICE_URL = process.env.ML_SERVICE_URL || "http://localhost:8000";
const ML_REQUEST_TIMEOUT_MS = Number(process.env.ML_REQUEST_TIMEOUT_MS || 3000);

async function getRankedCandidates(currentUser, candidates) {
  const controller = new AbortController();
  const timeoutId = setTimeout(() => controller.abort(), ML_REQUEST_TIMEOUT_MS);

  try {
    const response = await fetch(`${ML_SERVICE_URL}/recommend`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      signal: controller.signal,
      body: JSON.stringify({
        currentUser: {
          _id: currentUser._id.toString(),
          interests: currentUser.interests || [],
        },
        candidates: candidates.map((candidate) => ({
          _id: candidate._id.toString(),
          interests: candidate.interests || [],
        })),
      }),
    });

    if (!response.ok) return null;

    const data = await response.json();
    return data.ranked;
  } catch (err) {
    console.error("ML service unreachable:", err.message);
    return null;
  } finally {
    clearTimeout(timeoutId);
  }
}

export async function getRecommendedUsers(req, res) {
  try {
    const currentUser = await User.findById(req.user._id);

    if (!currentUser) {
      return res.status(404).json({ message: "User not found" });
    }

    const incomingRequests = await FriendRequest.find({
      recipient: currentUser._id,
      status: "pending",
    }).select("sender");
    const outgoingRequests = await FriendRequest.find({
      sender: currentUser._id,
      status: "pending",
    }).select("recipient");

    const incomingSenderIds = incomingRequests.map((request) => request.sender);
    const outgoingRecipientIds = outgoingRequests.map(
      (request) => request.recipient
    );

    const candidates = await User.find({
      _id: {
        $ne: currentUser._id,
        $nin: [
          ...currentUser.friends,
          ...incomingSenderIds,
          ...outgoingRecipientIds,
        ],
      },
      isOnboarded: true,
    }).select(
      "_id fullName profilePic bio nativeLanguage learningLanguage interests location"
    );

    if (candidates.length === 0) {
      return res.status(200).json([]);
    }

    const ranked = await getRankedCandidates(currentUser, candidates);

    if (!ranked) {
      return res.status(200).json(candidates);
    }

    const candidateMap = {};
    for (const candidate of candidates) {
      candidateMap[candidate._id.toString()] = candidate;
    }

    const result = ranked
      .filter((rankedCandidate) => candidateMap[rankedCandidate.userId])
      .map((rankedCandidate) => ({
        ...candidateMap[rankedCandidate.userId].toObject(),
        matchScore: Math.round(rankedCandidate.score * 100),
        sharedInterests: rankedCandidate.sharedInterests,
      }));

    return res.status(200).json(result);
  } catch (err) {
    console.error("getRecommendedUsers error:", err);
    res.status(500).json({ message: "Internal server error" });
  }
}

export async function getFriends(req, res) {
  try {
    const currentUser = await User.findById(req.user._id)
      .select("friends")
      .populate("friends", "fullName profilePic nativeLanguage bio");

    if (!currentUser) {
      return res.status(404).json({ message: "User not found" });
    }

    res.status(200).json(currentUser.friends);
  } catch (error) {
    console.error("Error fetching friends:", error);
    res.status(500).json({ message: "Server error" });
  }
}

export async function sendRequest(req, res) {
  try {
    const sender = req.user._id;
    const receiver = req.params.userId;
    const senderObject = await User.findById(sender);

    if (!senderObject) {
      return res.status(404).json({ message: "Sender not found" });
    }

    if (sender.toString() === receiver) {
      return res
        .status(400)
        .json({ message: "You can't send a request to yourself" });
    }
    const recipient = await User.findById(receiver);
    if (!recipient) {
      return res.status(404).json({ message: "Recipient not found" });
    }

    //check if user already friends
    if (
      senderObject.friends.some((friendId) => friendId.toString() === receiver)
    ) {
      return res
        .status(400)
        .json({ message: "You already friends to this user" });
    }

    const existingRequest = await FriendRequest.findOne({
      $or: [
        { sender: sender, recipient: receiver },
        { sender: receiver, recipient: sender },
      ],
    });

    if (existingRequest) {
      return res
        .status(400)
        .json({ message: "pending friend request already exist" });
    }
    const newRequest = new FriendRequest({
      sender,
      recipient: receiver,
    });
    await newRequest.save();
    res.status(200).json({ message: "Friend request sent successfully" });
  } catch (error) {
    console.error("Error sending friend request:", error);
    res.status(500).json({ message: "Server error" });
  }
}

export async function acceptRequest(req, res) {
  try {
    const { requestId } = req.params;

    const friendRequest = await FriendRequest.findById(requestId);

    if (!friendRequest) {
      return res.status(404).json({ message: "Friend request not found" });
    }

    // Verify the current user is the recipient
    if (friendRequest.recipient.toString() !== req.user.id) {
      return res
        .status(403)
        .json({ message: "You are not authorized to accept this request" });
    }

    friendRequest.status = "accepted";
    await friendRequest.save();

    // Add each user to the other's friends array
    await User.findByIdAndUpdate(friendRequest.sender, {
      $addToSet: { friends: friendRequest.recipient },
    });

    await User.findByIdAndUpdate(friendRequest.recipient, {
      $addToSet: { friends: friendRequest.sender },
    });

    res.status(200).json({ message: "Friend request accepted" });
  } catch (error) {
    console.log("Error in acceptFriendRequest controller:", error.message);
    res.status(500).json({ message: "Internal Server Error" });
  }
}

export async function getFriendRequests(req, res) {
  try {
    const incomingReqs = await FriendRequest.find({
      recipient: req.user.id,
      status: "pending",
    }).populate(
      "sender",
      "fullName profilePic nativeLanguage learningLanguage"
    );

    const acceptedReqs = await FriendRequest.find({
      sender: req.user.id,
      status: "accepted",
    }).populate("recipient", "fullName profilePic");

    res.status(200).json({ incomingReqs, acceptedReqs });
  } catch (error) {
    console.log("Error in getPendingFriendRequests controller", error.message);
    res.status(500).json({ message: "Internal Server Error" });
  }
}

export async function getOutgoingFriendRequests(req, res) {
  try {
    const outgoingRequests = await FriendRequest.find({
      sender: req.user.id,
      status: "pending",
    }).populate(
      "recipient",
      "fullName profilePic nativeLanguage learningLanguage"
    );

    res.status(200).json(outgoingRequests);
  } catch (error) {
    console.log("Error in getOutgoingFriendReqs controller", error.message);
    res.status(500).json({ message: "Internal Server Error" });
  }
}
