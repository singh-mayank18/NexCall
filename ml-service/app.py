from flask import Flask, request, jsonify
from sklearn.feature_extraction.text import TfidfVectorizer
from sklearn.metrics.pairwise import cosine_similarity
import os

app = Flask(__name__)


def interests_to_string(interests):
    if not interests:
        return ""
    return " ".join([i.lower().strip() for i in interests])


def get_shared_interests(a, b):
    return sorted(set(i.lower() for i in a) & set(i.lower() for i in b))


@app.route("/health", methods=["GET"])
def health():
    return jsonify({"status": "ok"})


@app.route("/recommend", methods=["POST"])
def recommend():
    body = request.get_json()
    if not body:
        return jsonify({"error": "Body required"}), 400

    current_user = body.get("currentUser")
    candidates = body.get("candidates", [])

    if not current_user or not isinstance(candidates, list):
        return jsonify({"error": "Invalid payload"}), 400

    if not candidates:
        return jsonify({"ranked": []})

    current_text = interests_to_string(current_user.get("interests", []))
    candidate_texts = [interests_to_string(c.get("interests", [])) for c in candidates]
    corpus = [current_text] + candidate_texts

    try:
        vectorizer = TfidfVectorizer(
            ngram_range=(1, 2), min_df=1, stop_words="english"
        )
        tfidf_matrix = vectorizer.fit_transform(corpus)
    except ValueError:
        return jsonify(
            {
                "ranked": [
                    {"userId": c["_id"], "score": 0, "sharedInterests": []}
                    for c in candidates
                ]
            }
        )

    similarities = cosine_similarity(tfidf_matrix[0], tfidf_matrix[1:]).flatten()

    scored = [
        {
            "userId": candidates[i]["_id"],
            "score": round(float(similarities[i]), 4),
            "sharedInterests": get_shared_interests(
                current_user.get("interests", []), candidates[i].get("interests", [])
            ),
        }
        for i in range(len(candidates))
    ]

    scored.sort(key=lambda x: x["score"], reverse=True)
    return jsonify({"ranked": scored})


if __name__ == "__main__":
    port = int(os.environ.get("PORT", 8000))
    app.run(host="0.0.0.0", port=port)
